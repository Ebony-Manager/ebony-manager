import "server-only";

import { createSign } from "node:crypto";

/**
 * Google Drive con la cuenta de servicio de la empresa (sin librería: un JWT
 * firmado y la API REST). Todo vive en la Unidad compartida cuyo ID está en
 * GOOGLE_DRIVE_ROOT_FOLDER_ID; la cuenta de servicio es miembro de esa unidad.
 * Variables (Vercel, nunca en el código):
 *   GOOGLE_SERVICE_ACCOUNT_JSON   el JSON completo de la llave
 *   GOOGLE_DRIVE_ROOT_FOLDER_ID   la unidad (o carpeta) raíz
 *   GOOGLE_DRIVE_IMPERSONATE      opcional: actuar en nombre de ese usuario
 */

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";
export const FOLDER_MIME = "application/vnd.google-apps.folder";
const ALL_DRIVES = "supportsAllDrives=true";

interface Credentials {
  clientEmail: string;
  privateKey: string;
}

/** El JSON de la llave; si al copiarlo se quedó fuera la "}" final, se completa. */
function parseKeyJson(raw: string): { client_email?: string; private_key?: string; type?: string; client_id?: string } {
  const text = raw.trim();
  try {
    return JSON.parse(text);
  } catch (err) {
    if (!text.endsWith("}")) return JSON.parse(`${text}\n}`);
    throw err;
  }
}

/** La llave de la cuenta de servicio (también la usa lib/google/gmail.ts). */
export function credentials(): Credentials | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    const json = parseKeyJson(raw);
    if (!json.client_email || !json.private_key) return null;
    return { clientEmail: json.client_email, privateKey: json.private_key.replace(/\\n/g, "\n") };
  } catch {
    return null;
  }
}

/** Para el diagnóstico (/api/drive/estado): qué falta, sin mostrar secretos. */
export async function driveDiagnosis(): Promise<Record<string, string | boolean>> {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const out: Record<string, string | boolean> = {
    GOOGLE_SERVICE_ACCOUNT_JSON: raw ? `presente (${raw.length} caracteres)` : "FALTA",
    GOOGLE_DRIVE_ROOT_FOLDER_ID: process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID ? "presente" : "FALTA",
    GOOGLE_DRIVE_IMPERSONATE: process.env.GOOGLE_DRIVE_IMPERSONATE ? "presente" : "no (está bien con Unidad compartida)",
    otras_variables_google: Object.keys(process.env).filter((k) => k.includes("GOOGLE") || k.includes("DRIVE")).join(", ") || "ninguna",
  };
  if (raw) {
    try {
      const json = parseKeyJson(raw);
      out.json_valido = raw.trim().endsWith("}") ? true : "sí (le faltaba la } final; la app la completa)";
      out.tipo = json.type ?? "?";
      out.cuenta_de_servicio = json.client_email ?? "FALTA client_email";
      out.llave_privada = json.private_key ? "presente" : "FALTA private_key";
    } catch (err) {
      out.json_valido = `NO se puede leer: ${err instanceof Error ? err.message : "error"} (empieza con «${raw.trim().slice(0, 1)}», termina con «${raw.trim().slice(-1)}»)`;
    }
  }
  out.conectado = driveEnabled();
  if (driveEnabled()) {
    try {
      await accessToken();
      out.llave_aceptada_por_google = true;
      const root = await getItem(driveRoot()!);
      out.raiz = `OK: «${root.name}»`;
    } catch (err) {
      out.error = err instanceof Error ? err.message : "error";
    }
  }
  return out;
}

export function driveRoot(): string | null {
  return process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim() || null;
}

/** ¿Están puestas las variables? (Sin ellas la app muestra "Drive no está conectado".) */
export function driveEnabled(): boolean {
  return credentials() !== null && driveRoot() !== null;
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

/** El «ID de cliente» de la cuenta de servicio (no es secreto): lo pide la consola de Workspace para la delegación. */
export function serviceAccountClientId(): string | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    return parseKeyJson(raw).client_id ?? null;
  } catch {
    return null;
  }
}

/** Firma el JWT de la cuenta de servicio y lo cambia por un token de Google (`sub`: actuar en nombre de ese usuario). */
export async function serviceAccountToken(scope: string, sub?: string): Promise<string> {
  const creds = credentials();
  if (!creds) throw new Error("Falta la llave de Google (GOOGLE_SERVICE_ACCOUNT_JSON en Vercel).");
  const now = Math.floor(Date.now() / 1000);
  const claims: Record<string, string | number> = { iss: creds.clientEmail, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 };
  if (sub) claims.sub = sub;
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify(claims))}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(creds.privateKey).toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
    cache: "no-store",
  });
  const json = (await res.json()) as { access_token?: string; error_description?: string; error?: string };
  if (!res.ok || !json.access_token) throw new Error(`Google no dio acceso: ${json.error_description ?? json.error ?? res.status}`);
  return json.access_token;
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const creds = credentials();
  if (!creds) throw new Error("Drive no está conectado (faltan las variables en Vercel).");
  const now = Math.floor(Date.now() / 1000);
  const claims: Record<string, string | number> = {
    iss: creds.clientEmail,
    scope: "https://www.googleapis.com/auth/drive",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const subject = process.env.GOOGLE_DRIVE_IMPERSONATE?.trim();
  if (subject) claims.sub = subject;
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify(claims))}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(creds.privateKey).toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
    cache: "no-store",
  });
  const json = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string; error?: string };
  if (!res.ok || !json.access_token) throw new Error(`Google no aceptó la llave: ${json.error_description ?? json.error ?? res.status}`);
  cachedToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000 };
  return cachedToken.value;
}

/**
 * Anota en Settings → Conexiones cómo va Drive: los errores de conexión
 * (llave, permisos, Google caído) siempre; lo que funciona, a lo sumo cada
 * 15 minutos por servidor. Un 404 (archivo que ya no existe) no es de la conexión.
 */
let lastOkRecorded = 0;
async function noteDrive(ok: boolean, detail: string) {
  if (ok && Date.now() - lastOkRecorded < 15 * 60_000) return;
  if (ok) lastOkRecorded = Date.now();
  try {
    const [{ createClient }, { recordRun }] = await Promise.all([import("@/lib/supabase/server"), import("@/lib/integrations/record")]);
    const supabase = await createClient();
    // Sin sesión de un usuario (el webhook de JotForm sube las actas a Drive) la base no acepta la nota: se omite,
    // y el webhook anota su propio resultado (incluidos los archivos) en «jotform:webhook». Leer la sesión de la
    // cookie no consulta a Supabase.
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    await recordRun(supabase, null, "drive", ok, detail);
  } catch {
    // Sin sesión (ej. fuera de una petición): no se anota.
  }
}

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  let token: string;
  try {
    token = await accessToken();
  } catch (err) {
    await noteDrive(false, err instanceof Error ? err.message : "error");
    throw err;
  }
  const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) {
    let detail = `${res.status}`;
    try {
      detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? detail;
    } catch {}
    if (res.status === 401 || res.status === 403 || res.status >= 500) await noteDrive(false, `Drive ${res.status}: ${detail}`);
    throw new Error(`Drive: ${detail}`);
  }
  await noteDrive(true, "respondió bien");
  return res;
}

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  size: number | null;
  modifiedTime: string;
  webViewLink: string | null;
  hasThumbnail: boolean;
  /** Huella del contenido: dos archivos con la misma son el mismo (null en carpetas y documentos de Google). */
  md5: string | null;
  parentId?: string | null;
}

const ITEM_FIELDS = "id,name,mimeType,size,modifiedTime,webViewLink,hasThumbnail,thumbnailLink,parents,md5Checksum";

type RawItem = { id: string; name: string; mimeType: string; size?: string; modifiedTime: string; webViewLink?: string; hasThumbnail?: boolean; parents?: string[]; md5Checksum?: string };
const mapItem = (f: RawItem): DriveItem => ({
  id: f.id,
  name: f.name,
  mimeType: f.mimeType,
  isFolder: f.mimeType === FOLDER_MIME,
  size: f.size ? Number(f.size) : null,
  modifiedTime: f.modifiedTime,
  webViewLink: f.webViewLink ?? null,
  hasThumbnail: !!f.hasThumbnail,
  md5: f.md5Checksum ?? null,
});

/** Lo que hay dentro de una carpeta: carpetas primero, luego por nombre. */
export async function listFolder(folderId: string): Promise<DriveItem[]> {
  const items: DriveItem[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${folderId.replace(/'/g, "")}' in parents and trashed = false`,
      fields: `nextPageToken,files(${ITEM_FIELDS})`,
      orderBy: "folder,name_natural",
      pageSize: "200",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      corpora: "allDrives",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const json = (await (await driveFetch(`${API}/files?${params}`)).json()) as { files: RawItem[]; nextPageToken?: string };
    items.push(...json.files.map(mapItem));
    pageToken = json.nextPageToken;
  } while (pageToken);
  return items;
}

export async function getItem(id: string): Promise<DriveItem & { thumbnailLink: string | null }> {
  const res = await driveFetch(`${API}/files/${encodeURIComponent(id)}?fields=${ITEM_FIELDS}&${ALL_DRIVES}`);
  const raw = (await res.json()) as RawItem & { thumbnailLink?: string };
  return { ...mapItem(raw), parentId: raw.parents?.[0] ?? null, thumbnailLink: raw.thumbnailLink ?? null };
}

/** Borrar = mandar a la papelera de Drive (se puede recuperar ahí por 30 días). */
export async function trashItem(id: string): Promise<void> {
  await driveFetch(`${API}/files/${encodeURIComponent(id)}?fields=id&${ALL_DRIVES}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
}

/** Cambia el nombre de un archivo o carpeta (el identificador, y por tanto los enlaces, no cambian). */
export async function renameItem(id: string, name: string): Promise<void> {
  await driveFetch(`${API}/files/${encodeURIComponent(id)}?fields=id&${ALL_DRIVES}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: name.trim() }),
  });
}

export async function createFolder(name: string, parentId: string): Promise<string> {
  const res = await driveFetch(`${API}/files?fields=id&${ALL_DRIVES}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: name.trim() || "Sin nombre", mimeType: FOLDER_MIME, parents: [parentId] }),
  });
  return ((await res.json()) as { id: string }).id;
}

/** El contenido del archivo (para verlo dentro de la app). */
export async function downloadFile(id: string): Promise<Response> {
  return driveFetch(`${API}/files/${encodeURIComponent(id)}?alt=media&${ALL_DRIVES}`);
}

/** La miniatura de Google (necesita el token, por eso pasa por la app). */
export async function downloadThumbnail(link: string): Promise<Response> {
  return driveFetch(link);
}

/**
 * Subida directa del navegador a Google: la app abre una sesión "resumable"
 * con el token y devuelve su dirección; el navegador manda el archivo ahí
 * (sin pasar por Vercel, así no hay límite de tamaño de la función).
 */
export async function startUpload(parentId: string, name: string, mimeType: string, size: number, origin: string | null): Promise<string> {
  const res = await driveFetch(`${UPLOAD_API}/files?uploadType=resumable&${ALL_DRIVES}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": mimeType || "application/octet-stream",
      "X-Upload-Content-Length": String(size),
      ...(origin ? { Origin: origin } : {}),
    },
    body: JSON.stringify({ name, parents: [parentId] }),
  });
  const location = res.headers.get("location");
  if (!location) throw new Error("Drive no devolvió la dirección de subida.");
  return location;
}

/** Sube un archivo de cualquier tamaño desde el servidor (sesión «resumable»). Devuelve su id. */
export async function uploadLarge(name: string, mimeType: string, data: ArrayBuffer, parentId: string): Promise<string> {
  if (data.byteLength <= 4 * 1024 * 1024) return uploadBytes(name, mimeType, data, parentId);
  const session = await startUpload(parentId, name, mimeType, data.byteLength, null);
  const res = await fetch(session, { method: "PUT", headers: { "Content-Type": mimeType || "application/octet-stream" }, body: data, cache: "no-store" });
  if (!res.ok) throw new Error(`Drive no aceptó el archivo (${res.status}).`);
  return ((await res.json()) as { id: string }).id;
}

/** Carpetas (no borradas) con ese nombre exacto en las unidades que ve la cuenta, con su carpeta madre. */
export async function findFoldersByName(name: string): Promise<{ id: string; parents: string[] }[]> {
  const params = new URLSearchParams({
    q: `name = '${name.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}' and mimeType = '${FOLDER_MIME}' and trashed = false`,
    fields: "files(id,parents)",
    pageSize: "20",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
    corpora: "allDrives",
  });
  const json = (await (await driveFetch(`${API}/files?${params}`)).json()) as { files: { id: string; parents?: string[] }[] };
  return json.files.map((f) => ({ id: f.id, parents: f.parents ?? [] }));
}

/** Las carpetas madre de un archivo o carpeta. */
export async function getParents(id: string): Promise<string[]> {
  const res = await driveFetch(`${API}/files/${encodeURIComponent(id)}?fields=parents&${ALL_DRIVES}`);
  return ((await res.json()) as { parents?: string[] }).parents ?? [];
}

/** Mueve un archivo o carpeta (su id y su enlace no cambian). */
export async function moveItem(id: string, from: string[], to: string): Promise<void> {
  const params = new URLSearchParams({ addParents: to, fields: "id", supportsAllDrives: "true" });
  if (from.length) params.set("removeParents", from.join(","));
  await driveFetch(`${API}/files/${encodeURIComponent(id)}?${params}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
}

/** Sube un archivo pequeño (PDF, foto) desde el servidor. Devuelve su id. */
export async function uploadBytes(name: string, mimeType: string, data: ArrayBuffer, parentId: string): Promise<string> {
  const boundary = `ebony${Date.now().toString(36)}`;
  const meta = JSON.stringify({ name, parents: [parentId], mimeType });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    data,
    `\r\n--${boundary}--`,
  ]);
  const res = await driveFetch(`${UPLOAD_API}/files?uploadType=multipart&fields=id&${ALL_DRIVES}`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  return ((await res.json()) as { id: string }).id;
}

export const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;

/** Donde cae lo que manda el cliente (planos, diseño): se crea con la oportunidad. */
export const CLIENT_INFO_FOLDER = "INFORMACION DE CLIENTE";
/** Fotos y videos del mueble presentado completo en taller, antes de instalar (evidencia). */
export const SHOP_PRESENTATION_FOLDER = "PRESENTACION EN TALLER";
/** Las subcarpetas de un proyecto (como se organizan hoy en Ebony); se crean al aprobar. */
export const PROJECT_SUBFOLDERS = ["COTIZACION", "DESPIECE", CLIENT_INFO_FOLDER, "LAYOUT", "MEDIDAS", "PRESENTACION", "SKETCHUP"] as const;

/** Crea las subcarpetas que falten (por nombre) y devuelve nombre → id. */
export async function ensureSubfolders(parentId: string, names: readonly string[]): Promise<Map<string, string>> {
  const existing = (await listFolder(parentId)).filter((i) => i.isFolder);
  const byName = new Map(existing.map((i) => [i.name.trim().toUpperCase(), i.id]));
  const out = new Map<string, string>();
  for (const name of names) {
    const id = byName.get(name.toUpperCase()) ?? (await createFolder(name, parentId));
    out.set(name, id);
  }
  return out;
}

/** ¿El archivo está dentro de esta carpeta (en cualquier subcarpeta, hasta 10 niveles)? */
export async function isInsideFolder(fileId: string, folderId: string): Promise<boolean> {
  let current = [fileId];
  for (let depth = 0; depth < 10 && current.length; depth++) {
    const parents = (await Promise.all(current.map((id) => getParents(id).catch(() => [] as string[])))).flat();
    if (parents.includes(folderId)) return true;
    current = [...new Set(parents)];
  }
  return false;
}
