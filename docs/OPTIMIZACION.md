# Optimización de Ebony Manager — historial y reglas

> Lo lee y lo actualiza la sesión dedicada «Optimización» (revisión programada lunes y jueves 17:37, hora de Panamá).
> Cada revisión agrega su resultado al final de «Historial». Creado el 17 nov 2026.

## Alcance
Todo lo que haga la app más barata, más rápida o más estable:
- **Supabase** (proyecto `jdfkfbopecqvvyxherku`): consultas por ruta y por usuario/minuto (bucles, precargas, fichas armadas
  dos veces), fotos de Storage por bucket y `cf_cache_status`, `/auth/v1/user` vs `jwks`, `rpc/save_quote`, movimientos de
  contratistas y planilla, errores en postgres/auth, fallos de push («Push falló»), asesores de seguridad y rendimiento.
- **Vercel** (equipo `ebony-manager`, proyecto `ebony-manager`): errores en producción, funciones lentas o que fallan,
  invocaciones, uso de ancho de banda y de minutos de compilación, despliegues fallidos.
- **Velocidad**: páginas lentas, consultas en serie que podrían ir en paralelo, datos que se piden de más, tamaño de lo que
  se manda al navegador, imágenes sin miniatura.
- **Google Drive / Jotform / Alegra**: llamadas de más o que fallan.

## Reglas
- Responder y reportar **en español**, en palabras simples (Carlos no es programador). Dar una estimación del efecto.
- **Al terminar cada revisión, mandar notificación al teléfono** (`PushNotification`, una línea < 200 caracteres con lo
  principal: tráfico vs. la vez anterior y si hay algo que Carlos deba aprobar). Lo pidió Carlos el 17 nov 2026.
- **Cambios de datos o del cotizador: avisar antes** y esperar el sí. Mejoras de código claras y seguras (bucles, precargas,
  consultas duplicadas): se pueden proponer o hacer; si hay duda, proponer.
- Antes de subir: `npx tsc --noEmit`, `npx eslint`, `npx vitest run` y `npx next build`. Seguir `CLAUDE.md` y `UI-RULES.md`.
- Commits con la línea de coautoría que indique la sesión. Se sube a `main` y se despliega a producción con Vercel
  (`create_deployment`, `gitSource` github `Ebony-Manager/ebony-manager`, `ref: main`, con el `sha` exacto). La compilación tarda ~5 min.
- **Revisión diaria silenciosa (desde el 11 dic, pedida por Carlos):** 16:35 hora de Panamá, mar/mié/vie (sin fines de semana desde el 13 dic, pedido de Carlos); guarda las cifras
  del día (los registros de Supabase duran ~24 h en el plan gratis) y solo avisa si hay algo que corregir. Lunes y jueves, la completa.
- Logs de Supabase: `query_logs` en ventanas de ≤ 24 h (la ruta está en `log_attributes['request.path']`; no hay usuario,
  usar `request.headers.cf_connecting_ip` — las IP de Vercel/AWS son el servidor de la app).

## Referencias y arreglos hechos
- **6 nov 2026:** ~31,000 consultas en un día laboral · 0 `/auth/v1/user` · ~690 fotos · 1,282 `save_quote`.
- **Commit `eda0b6f`:** se quitó la precarga de listas.
- **Commit `24bd09e` (16 nov):** la ficha de proyecto se armaba **dos veces** tras cada cambio (la acción ya revalidaba y la
  pantalla hacía además `router.refresh()`): se quitó el refresco extra en diseñadoras, actas, edición de proyecto y contratos;
  la carpeta de Drive sale del mismo proyecto (una consulta menos por ficha). Estimado: −10 % en días de mucho uso de Proyectos.
  **Verificar en la próxima revisión** que bajó.
- **2 dic 2026 (aprobado por Carlos):** (1) Taller se refrescaba solo cada 3 min con la pantalla abierta, rearmando todo
  (layout + página ≈ 11 consultas) aunque nada cambiara — el lunes 30 fueron ~390 rearmados ≈ 4,300 consultas (~30 % del día)
  y la causa del alza de `profiles`/`app_notification_recipients`. Ahora pide solo la huella del tablero
  (`getTallerFingerprintAction`, 2 consultas) y se rearma si cambió algo o cada 30 min. Estimado: −75–85 % del tráfico de Taller
  abierto. (2) La nota de Drive (`noteDrive`) ya no se intenta sin sesión de usuario (webhook de JotForm) → se acaba el
  `record_integration_run drive TOKEN_INVALIDO`; el webhook sigue anotando su resultado en `jotform:webhook`.
  **Verificar:** `rpc/taller_projects` y `profiles` por día deben bajar; 0 `TOKEN_INVALIDO` en Vercel.
- **Patrón a buscar en otras fichas:** acción con `revalidatePath` + `router.refresh()` en la pantalla = doble armado.

## Historial

### 16 nov 2026 (revisión del lunes; cubre vie 13 → lun 16 22:38 UTC)
| Día | Consultas |
|---|---|
| Vie 13 | 13,561 (día laboral; −55 % vs 6 nov) |
| Sáb 14 | 3,402 |
| Dom 15 | 1,873 |
| Lun 16 (hasta 22:38 UTC) | 5,693 |
- `/auth/v1/user`: 2 · 0 · 0 · 0. `jwks`: 130–600/día (normal).
- Fotos: 792 (vie) y 711 (lun); sobre todo `inventory-photos` (~460–490); caché 71 % HIT (502/711 el lunes).
- `save_quote`: 487 (vie), 245 (dom), 1,021 (lun) — ráfagas de 10–20/min al editar (autoguardado), sin bucles.
- `contractor_ledger_entries` 787 y `payroll_entries` 492 el viernes; < 120 el fin de semana.
- Sin errores en postgres el lunes; sin 4xx/5xx en edge.
- Pico: vie 13 22:40 UTC, 357 consultas/min = fichas de proyecto armadas dos veces (arreglado en `24bd09e`).

### 23 nov 2026 (revisión del lunes; cubre lun 16 22:38 → lun 23 22:37 UTC — la del jueves 19 no corrió: se reinició la sesión)
| Día (UTC) | Consultas | Fotos | `save_quote` | `contractor_ledger` / `payroll` |
|---|---|---|---|---|
| Mar 17 | 13,681 | 4,194 | 158 | 125 / 122 |
| Mié 18 | 10,566 | 1,284 | 1,178 | 232 / 75 |
| Jue 19 | 5,781 | 504 | 449 | 290 / 67 |
| Vie 20 | 6,367 | 1,017 | 596 | 237 / 20 |
| Sáb 21 | 1,752 | 290 | 0 | 10 / 8 |
| Dom 22 | 403 | 59 | 20 | 0 / 0 |
| Lun 23 | 8,693 | 543 | 108 | 93 / 29 |
- **Arreglo `24bd09e` confirmado:** consultas a `projects` en un día laboral 639 (vie 13) → 198 (vie 20) y 396 (lun 23), ≈ −40 %.
  Las tablas hijas (`project_*`) no bajaron (860 → 991 el lunes; más uso de las fichas). Sin picos de doble armado.
- **Mar 17:** 4,529 de las 13,681 consultas (y casi todo el salto de fotos, `inventory-photos`, 17:30–18:35 UTC) vinieron de
  servidores `node` en Google Cloud (35.184.*, 136.113.*, 34.1xx.*) que **no son Vercel** (Vercel sale por AWS 44.*/3.*):
  probablemente las sesiones de trabajo del barrido de diseño abriendo la app con datos reales. El lunes 23 fueron solo 619.
  No es tráfico de usuarios; la caché sirvió ~93 % de esas fotos.
- Pico sin fotos: mié 18 04:54 UTC, 253/min (de noche: contratos, proyectos, entregas, pintores) — también sesión de trabajo.
- `/auth/v1/user`: 0 todos los días. `jwks`: ~430–460 en días laborales (normal). Sin 5xx en edge; sin errores en postgres el lunes.
- Asesores de seguridad: sin novedades (las funciones con token para formularios/cron por diseño; protección de contraseñas filtradas apagada — solo aplica si se activa login con contraseña).
- Vercel: sin despliegues fallidos en la semana. Errores: aviso `url.parse()` (de una librería, inofensivo); 1 «Push falló» 410
  (suscripción vencida, se limpia sola); **`record_integration_run drive TOKEN_INVALIDO` 3 veces (10–23 nov) desde
  `/api/jotform/webhook`**: el webhook no logra anotar el estado de Drive en Settings → Conexiones (Drive en sí no se reportó caído). Revisar.

### 26 nov 2026 (revisión del jueves; cubre lun 23 22:37 → jue 26 22:38 UTC)
| Día (UTC) | Consultas | Fotos (HIT) | `save_quote` | `projects` | ledger / payroll | node GCP |
|---|---|---|---|---|---|---|
| Mar 24 | 8,293 | 862 (85 %) | 672 | 254 | 19 / 14 | 227 |
| Mié 25 | 5,804 | 628 (66 %) | 686 | 159 | 37 / 28 | 16 |
| Jue 26 (hasta 22:38) | 7,952 | 864 (82 %) | 379 | 283 | 25 / 21 | 429 |
- Estable y en línea con la semana anterior (5.8–8.3 mil en días laborales; muy lejos de los ~31,000 del 6 nov). `projects` sigue
  bajo (159–283/día vs 639 el 13 nov). `/auth/v1/user` 0; `jwks` 330–565; sin 5xx. Picos: 191/min (mar 24 18:35) y 255/min
  (jue 26 18:27), sin bucles. Sesiones de trabajo desde Google Cloud: poco (16–429/día).
- Vercel: `url.parse()` (aviso de librería, inofensivo); 1 «Push falló» 410 de Apple (suscripción vencida, se limpia sola).
- **`record_integration_run drive TOKEN_INVALIDO` subió a 8 (5 nuevos en 3 días).** Causa encontrada: `src/lib/google/drive.ts:134`
  anota el resultado de Drive con la sesión del usuario (`token null`), pero cuando Drive se usa desde `/api/jotform/webhook`
  no hay usuario → la base rechaza la nota. Drive hace su trabajo; solo no queda anotado en Settings → Conexiones.
  Arreglo propuesto (pendiente del sí de Carlos): pasar el cliente y token del webhook a esa nota, o no anotar cuando no hay sesión.
- Código nuevo que toca Drive: subidas de hasta 200 MB directo del navegador a Drive (`5f53040`) y elegir archivos del Drive del
  proyecto sin copiarlos (`e88c746`) — no pasan por el servidor, así que no suman tráfico a Vercel.

### 30 nov 2026 (revisión del lunes; cubre jue 26 22:38 → lun 30 22:38 UTC)
| Día (UTC) | Consultas | Fotos (HIT) | `save_quote` | `projects` | ledger / payroll | node GCP |
|---|---|---|---|---|---|---|
| Vie 27 | 10,601 | 1,162 (81 %) | 748 | 393 | 122 / 33 | 903 |
| Sáb 28 | 1,264 | 60 | 19 | 49 | 39 / 29 | 59 |
| Dom 29 | 3,344 | 170 | 0 | 77 | 57 / 28 | 454 |
| Lun 30 (hasta 22:38) | 14,080 | 864 (62 %) | 494 | 271 | 158 / 123 | 1,497 |
- Lunes 30 = el día más alto desde el 17 nov, pero sin bucles: pico 205/min (21:31 UTC, 8 IP), sin 5xx. ~1,500 son sesiones de
  trabajo (Google Cloud). El resto es uso real: estreno de Taller por categoría / muestras / colores (cada carga de Taller pide
  ~6 RPC: `taller_projects`, `taller_painters`, `taller_people`, `my_taller_kinds`, `my_contractor_id`, `veneer_types`, ~340–390 c/u).
- **`profiles` 2,121 y `app_notification_recipients` 1,122 el lunes** (lun 23: 1,105 y 459). Salen del layout `(app)`
  (`requireProfile` + `getUnseenNoticeCount`) en cada armado completo de página o acción que revalida. Crecieron al ritmo del
  uso; no se vio la misma ficha armada varias veces por segundo (máx. 4–6/s por servidor). Vigilar el jueves; si sigue subiendo
  más que el uso, revisar qué acciones revalidan el layout entero.
- `/auth/v1/user`: 2 el lunes (0 el resto). `jwks` 122–791. Fotos: caché más baja el lunes (62 %) por fotos nuevas de muestras.
- Vercel: `url.parse()` (inofensivo); 1 «Push falló» 410 de Apple (se limpia sola). `drive TOKEN_INVALIDO`: 1 más (sáb 28).
  El arreglo de la nota de Drive sigue esperando el sí de Carlos (ver 26 nov).

### 3 dic 2026 (revisión del jueves; cubre lun 30 22:38 → jue 3 22:37 UTC; arreglo `d1de235` en producción desde el 2 dic ~01:00 UTC)
| Día (UTC) | Consultas | Fotos (HIT) | `save_quote` | `profiles` | avisos (layout) | rearmados de Taller | node GCP |
|---|---|---|---|---|---|---|---|
| Mar 1 (antes del arreglo) | 10,840 | 689 (77 %) | 1,307 | 2,476 | 465 | 117 | 408 |
| Mié 2 | 11,717 | 463 (67 %) | 1,080 | 2,371 | 311 | 102 | 169 |
| Jue 3 (hasta 22:37) | 10,086 | 788 (82 %) | 567 | 1,700 | 381 | 57 | 1,081 |
- **Drive `TOKEN_INVALIDO`: 0 desde el arreglo** (el último fue el 1 dic 21:42, antes de desplegar). Resuelto.
- **Taller:** rearmados completos 391 (lun 30) → 117 → 102 → 57. Parte es menos pantallas abiertas, parte el arreglo: `work_orders`
  (cargas + consultas de huella) quedó apenas encima de los rearmados (126 vs 102 el mié), o sea la huella casi nunca encontró
  cambios y no rearmó. Ahorro estimado: ~10 consultas por cada 3 min de pantalla abierta.
- **`profiles` alto no es un problema:** es ~1 por cada acción del servidor, porque cada una revisa el permiso (`requireModule`).
  El autoguardado del cotizador (`save_quote`, 570–1,300/día) es la mayor parte: cada guardado revisa el permiso una vez.
  Es una consulta mínima por llave; se deja así a propósito (si se guardara el permiso en memoria, quitarle un módulo a
  alguien tardaría en surtir efecto).
- Sin 5xx, `/auth/v1/user` 0, `jwks` normal. Vercel: solo el aviso `url.parse()` (inofensivo); sin fallos de push.

### 7 dic 2026 (revisión del lunes; cubre jue 3 22:37 → lun 7 22:37 UTC)
- **Hueco en los registros de Supabase:** 0 entradas de cualquier tipo del vie 4 00:00 al dom 6 ~23:00 UTC (proyecto `ACTIVE_HEALTHY`,
  sin alertas de salud; la app sí se usó: Vercel registró errores el vie 4). **Corregido el 11 dic:** no fue una falla de
  Supabase sino que los registros ya solo duran ~1 día (ver 10 dic).
  No hay cifras de esos días.
- Lun 7 (hasta 22:37): 8,149 consultas · fotos 383 (70 % HIT) · `profiles` 1,065 · `projects` 291 · Taller 35 rearmados ·
  `save_quote` 0 (nadie cotizó) · `/auth/v1/user` 2 · sin 5xx · 161 de sesiones de trabajo. Normal.
- Arreglos anteriores siguen bien: 0 `drive TOKEN_INVALIDO`; Taller bajo.
- **Nuevo:** vie 4 23:17–23:19 UTC, 6 × «Correo de aviso falló warehouse_out_stock Resend respondió 429» en `/almacen/revision`:
  una carga/ajuste de inventario de muchos productos agotó varios a la vez y los correos salieron de golpe; Resend rechazó
  los que pasaron su límite por segundo. **Arreglado (Carlos, 7 dic):** los avisos de agotado/bajo mínimo que nacen juntos de
  una sola operación (3 o más con la misma hora exacta) ya no van por correo — siguen en la campana; un agotado del día a día
  sí. Además `sendEmail` espera y reintenta (hasta 3 veces) si Resend responde 429, para cualquier otra ráfaga.
- Nuevas conexiones externas esta semana: Gmail de ventas@ (solicitudes por correo y adjuntos) y Google Calendar. Sin errores.

### 10 dic 2026 (revisión del jueves; cubre lun 7 22:37 → jue 10 22:37 UTC)
- **Los registros de Supabase solo guardan ~1 día:** la organización está en el plan **free** (`get_organization`), que
  conserva los registros unas 24 h. Por eso salen vacíos el vie 4–dom 6 (revisión del 7) y aquí el mar 8 y el mié 9 hasta las
  22:00 UTC. Cada revisión solo puede medir el último día. Opciones planteadas a Carlos: plan Pro (~$25/mes, 7 días de
  registros) o una revisión corta diaria; o dejarlo así.
- Jue 10 (hasta 22:37): **15,647 consultas** (el día más alto desde el 30 nov) · fotos 857 (79 % HIT) · `save_quote` 889 ·
  `profiles` 2,716 · `projects` 443 · Taller 147 rearmados · 134 de sesiones de trabajo · `/auth/v1/user` 0 · sin 5xx.
  Uso real: módulos nuevos de Diseño / orden de producción (`production_orders` 369, `production_supplier_picks` 305,
  `project_items` 268), Caja menuda y el cotizador.
- Pico: 15:43 UTC, 304/min desde 2 IP — ~13 fichas de proyecto completas en un minuto (repartidas en ~10 s distintos, no en el
  mismo segundo): alguien recorriendo proyectos (o una revisión de diseño), no un bucle. 22:19 UTC, 297/min con 95 IP: normal.
- Vercel: solo el aviso `url.parse()` (inofensivo). 1 despliegue fallido (`69d1e2d`, ajuste de inventario con aviso repetido),
  pero los siguientes salieron bien y lo incluyen; producción en `eae8d2c`. Sin fallos de correo ni de push.
- Arreglos anteriores (Taller por huella, nota de Drive, correos en lote y reintento 429) siguen en el código.
- Nota técnica: `query_logs` ya no acepta `\\.` en las expresiones; usar `[.]`.
- **11 dic, comprobado:** los registros duran ~24 h. Hoy ya no aparecen ni el lun 7 (medido el 7: 8,149) ni el mié 2 (medido el 3).
  Hasta el 3 dic sí se podía leer 7 días atrás (ej. el 24 nov se leyó el 17 nov), así que la retención bajó entre el 3 y el 7 dic.
  Carlos prefiere no pagar Pro. Propuesta: guardar cada día las cifras del día (revisión diaria corta y silenciosa) y mandarle el
  reporte solo lunes y jueves, como hasta ahora. Pendiente de su sí.
- **11 dic — Vercel avisó 75 % del «Fluid Active CPU» (4 h/mes del plan Hobby gratis).** Es el tiempo que el servidor de Vercel
  pasa trabajando (armar páginas, acciones, achicar fotos, el cron). El desglose por ruta pide Observability Plus (de pago), así
  que no se puede ver desde aquí. Medido en local: cada miniatura de foto (`/api/foto?w=240`, sharp) ≈ 90 ms de CPU; con
  ~800 fotos/día ≈ 0.5 h/mes. El resto es armar páginas y acciones: crece con el uso (módulos nuevos, más gente). No hay un
  bucle que arreglar. Si llega al 100 %, el plan Hobby puede pausar la app hasta el siguiente ciclo. Nota: el Hobby es para uso
  personal no comercial; un equipo Pro de Vercel puede alojar varios proyectos (Ebony y Bonsai). Corrección (Carlos, 11 dic): el Hobby no tiene ciclo;
  cuenta los últimos 30 días móviles (cada día deja de contar 30 días después). Pendiente: captura de Vercel → Usage para ver la
  tendencia diaria y qué funciones gastan más.
- **11 dic — captura de Vercel → Usage (últimos 30 días):** Fluid Active CPU 2 h 59 m / 4 h · Function Invocations 288K / 1M
  (~9,600 al día) · CDN 186K · Fast Origin Transfer 4 GB / 10 GB · Fast Data Transfer 3.06 GB / 100 GB. CPU / invocación ≈ 37 ms:
  nada pesado, son **muchas** invocaciones. Las pantallas reales son ~1,000–1,500 al día (según Supabase), así que la mayoría eran
  **precargas del menú**: cada `Link` visible (rail, barra del teléfono, «Volver», campana) precargaba su ruta al aparecer y lo
  repetía cada pocos minutos con la pantalla abierta. **Arreglo:** `NavLink` (`src/components/shared/nav-link.tsx`) precarga solo al
  pasar el mouse, enfocar o empezar a tocar; usado en `sidebar`, `mobile-nav`, `mobile-more-sheet` y `page-header`. Las listas ya
  tenían `prefetch={false}` (`eda0b6f`). Estimado: −50–70 % de invocaciones y del CPU de Vercel. **Verificar** en la captura de
  Usage en ~1 semana (el total de 30 días baja despacio).

### 14 dic 2026 (revisión del lunes; cubre jue 10 22:37 → lun 14 22:37 UTC; cifras de cada día tomadas en su revisión diaria)
| Día (24 h hasta ~16:35 Panamá) | Consultas | Fotos (HIT) | `save_quote` | `profiles` | `projects` | Taller | ledger / payroll |
|---|---|---|---|---|---|---|---|
| Vie 11 | 8,071 | 461 (75 %) | 421 | 1,418 | 260 | 117 | 116 / 55 |
| Sáb 12 | 3,067 | 214 (86 %) | 0 | 496 | 102 | 32 | 39 / 36 |
| Dom 13 | 391 | 10 | 0 | 137 | 4 | 0 | 6 / 11 |
| Lun 14 (hasta 17:37) | 14,435 | 1,454 (73 %) | 603 | 2,297 | 485 | 108 | 183 / 250 |
- Sin bucles: picos 343/min (jue 10, 10 IP), 213/min (sáb), 104/min (dom), 327/min (lun 19:21 UTC, 6 IP). Sin 5xx; `/auth/v1/user` 0–1.
- **Lunes:** muchas fotos (1,454) y consultas de personal por la función nueva **Ponchar** (entrada/salida desde el celular con
  selfie) y los cumpleaños: `payroll_employees` 612, `contractors` 417, `rpc/my_staff_photo` 318, `attendance_punches` 270. Es uso
  nuevo, no un error; vigilar que no se repita en bucle (ej. la foto de la persona pedida en cada pantalla).
- Vercel: aviso `url.parse()` (inofensivo) y 4 «Push falló» 410 de un iPhone dado de baja (sáb 12, se limpia solo). La revisión del
  sáb no pudo ver los errores (permiso denegado esa vez). El cambio de menú `NavLink` (11 dic) está en producción; su efecto en el
  CPU de Vercel se ve en la captura de Usage (pendiente de Carlos, ~18 dic).
- Revisión diaria: desde el 13 dic solo mar/mié/vie (Carlos); sábados y domingos se pierden (poco uso).

### 16 dic 2026 — aviso de cumpleaños (revisión diaria del mar 15 + arreglo aprobado por Carlos)
- **Mar 15 (24 h hasta 16:35 Panamá):** 19,572 consultas (máximo desde nov) · fotos 2,602 (80 % HIT) · `save_quote` 320 ·
  `profiles` 2,314 · `projects` 459 · Taller 84 · ledger / payroll 245 / 778 · `payroll_employees` 1,077 · `my_staff_photo` 343 ·
  sin 5xx · pico 236/min (3 IP), sin bucles. Parte es Ponchar (selfies).
- **Causa encontrada:** el aviso de cumpleaños (`services/birthdays.ts`) se armaba en el layout `(app)` en **cada pantalla**:
  empleados + contratistas + `allowed_emails` y la foto firmada de nuevo (≈ 300 × 3 consultas al día, y la foto se volvía a bajar).
- **Arreglo (`birthday-actions.ts`, `birthday-banner.tsx`):** el aviso pregunta quién cumple solo la primera vez del día en cada
  equipo (marca en el navegador); el servidor busca la lista una sola vez al día para todos (`unstable_cache` con el día en la llave)
  y solo mira «soy yo» si alguien cumple. El layout ya no la pide. Estimado: −900 consultas/día y menos fotos repetidas.
  Lo de Carlos: «una vez al día, se ve una vez y chao». Un cumpleaños agregado a mitad del día sale al día siguiente.

### 16 dic 2026 (revisión completa del jueves, adelantada al miércoles por pedido de Carlos; cubre lun 14 22:37 → mié 16 22:00 UTC)
| Día (24 h hasta ~16:35 Panamá) | Consultas | Fotos (HIT) | `save_quote` | `profiles` | `projects` | Taller | ledger / payroll | `payroll_employees` |
|---|---|---|---|---|---|---|---|---|
| Mar 15 | 19,572 | 2,602 (80 %) | 320 | 2,314 | 459 | 84 | 245 / 778 | 1,077 |
| Mié 16 | 17,711 | 2,366 (81 %) | 621 | 2,655 | 528 | 77 | 519 / 403 | 432 |
- **Cumpleaños arreglado (`b6e0900`, 14:45 UTC):** la búsqueda de cumpleaños pasó de 105 veces (antes) a 1 en las 7 h siguientes;
  `payroll_employees` 1,077 → 432. Sin 5xx; picos 236/min y 217/min, sin bucles. Vercel: solo `url.parse()`; 0 despliegues fallidos.
- **Captura de Vercel → Usage (mié 16, 30 días):** Fluid Active CPU **3 h 15 m / 4 h** (11 dic: 2 h 59 m) · Function Invocations
  **291K** (11 dic: 288K) · CDN 195K · Fast Origin Transfer 3.91 GB / 10 GB. Las invocaciones casi no subieron aunque el uso real
  sí (Supabase pasó de ~8–10 mil a 14–19 mil consultas al día): el arreglo del menú (`NavLink`) está funcionando. El CPU subió
  16 min en 5 días: los días nuevos gastan más CPU por invocación.
- **De dónde sale ese CPU extra: las miniaturas de fotos.** En 24 h, `/api/foto` (que achica cada foto con sharp, ~70–90 ms de CPU
  cada una) bajó de Supabase: `inventory-photos` 668 (95 distintas), `employee-photos` 515 (**solo 25 distintas**, ~20 veces cada
  una), `contractor-photos` 164 (9 distintas), `inspection-photos` 169, `quote-images` 133. Las fotos del personal se piden mucho
  por Ponchar y los avatares: cada teléfono nuevo las baja y el servidor las vuelve a achicar. ≈ 1,650 achicadas/día ≈ 2 min de
  CPU/día ≈ 1 h de las 4 h.
- **Propuesto (pendiente del sí de Carlos):** que el servidor guarde en memoria las miniaturas ya achicadas (siguen pasando por el
  control de permisos de cada usuario) para no volver a achicar la misma foto. Estimado: −30–60 min de CPU al mes. Cambio solo de
  código; no toca datos.
- Proyección: si sigue subiendo ~3 min/día, el CPU llegaría a 4 h a fines de diciembre (los feriados pueden frenarlo).
- **16 dic — hecho (Carlos dijo sí):** `/api/foto` guarda en memoria las miniaturas ya achicadas (`src/lib/thumb-cache.ts`, hasta
  400 fotos / 24 MB por servidor). El permiso se sigue revisando en cada pedido (la foto se baja con la sesión de quien la ve antes
  de mirar la memoria); solo se evita volver a achicar. Si Vercel reinicia el servidor, se vuelven a hacer. **Verificar** el CPU en la
  captura de Usage la próxima semana.

### 17 dic 2026 (revisión del jueves, corta: la completa se adelantó al 16; cubre mié 16 22:38 → jue 17 22:37 UTC)
- Jue 17: **14,276 consultas** · fotos 2,928 (84 % HIT) · `save_quote` 897 · `profiles` 2,352 · `projects` 397 · Taller 35 ·
  ledger / payroll 417 / 74 · `/auth/v1/user` 0 · sin 5xx · pico 214/min (25 IP), sin bucles · 139 de sesiones de trabajo.
- **Cumpleaños:** 3 búsquedas en todo el día (antes ~300); `payroll_employees` 140 (mar 15: 1,077). Confirmado.
- **Miniaturas en memoria (`adfebde`):** las fotos del personal se siguen bajando de Supabase (749 pedidos, 25 fotos) porque el
  permiso se revisa en cada pedido — es lo esperado; lo que se ahorra es el achicado (CPU de Vercel), que solo se ve en la
  captura de Usage. Pedirla a Carlos ~lun 21.
- Vercel: solo `url.parse()` (inofensivo); 0 despliegues fallidos.

### 21 dic 2026 (revisión del lunes; cubre vie 18 05:00 → lun 21 22:37 UTC)
| Día (24 h hasta ~16:35 Panamá) | Consultas | Fotos (HIT) | `save_quote` | `profiles` | `projects` | Taller | ledger / payroll |
|---|---|---|---|---|---|---|---|
| Vie 18 | 9,678 | 1,424 (85 %) | 440 | 1,511 | 283 | 52 | 86 / 14 |
| Lun 21 | 5,114 | 548 (70 %) | 735 | 1,296 | 63 | 33 | 76 / 36 |
- Sáb 19 y dom 20 sin medir (sin revisión el fin de semana, por pedido de Carlos; Supabase guarda solo ~24 h).
- Lunes tranquilo (semana de fiestas): sin 5xx; solo 2 errores 401 (`my_staff_photo`, sesión vencida). Pico 160/min (29 IP),
  sin bucles. `payroll_employees` 52 y cumpleaños siguen bajos. `/auth/v1/user` 68 vs `jwks` 229. 238 de sesiones de trabajo.
- Vercel: solo el aviso `url.parse()` (18 desde el vie, inofensivo); 0 despliegues fallidos.
- Asesores de Supabase: los de siempre (funciones con ficha protegida por token); nuevo aviso informativo: `calendar_events`
  tiene RLS sin políticas (solo se lee desde el servidor; no es un riesgo, solo nadie con sesión normal la ve).
- Cambios de otras sesiones (`2e3c1bc`): recordatorio diario a la diseñadora de órdenes «Por corregir» (un cron más al día;
  impacto mínimo).
- **Pendiente:** captura de Vercel → Usage para ver si las miniaturas en memoria (`adfebde`, 16 dic) bajaron el CPU
  (referencia: 3 h 15 m el 16 dic).
- **Captura de Vercel → Usage (lun 21, 30 días):** Fluid Active CPU **3 h 13 m / 4 h** (16 dic: 3 h 15 m; iba subiendo
  ~3 min/día y se proyectaba ~3 h 30 m) · Invocations **273K** (291K) · CDN 185K · Fast Origin Transfer 3.78 GB / 10 GB.
  El CPU dejó de subir: las miniaturas en memoria ayudan, aunque parte es por la semana de fiestas (menos uso). Volver a
  mirar a mediados de enero, con uso normal.

### 24 dic 2026 (revisión del jueves; cubre lun 21 23:30 → jue 24 22:37 UTC)
| Día (24 h hasta ~16:35 Panamá) | Consultas | Fotos (HIT) | `save_quote` | `profiles` | `projects` | Taller | ledger / payroll |
|---|---|---|---|---|---|---|---|
| Mar 22 | 13,879 | 804 (66 %) | 361 | 2,055 | 371 | 71 | 101 / 44 |
| Mié 23 | 11,432 | 660 (63 %) | 286 | 1,736 | 458 | 32 | 141 / 61 |
| Jue 24 | 5,058 | 522 (69 %) | 220 | 852 | 134 | 8 | 130 / 167 |
- Semana de fiestas: el 24 cayó a la mitad. Sin 5xx en los tres días; 8 respuestas 4xx el 24 (sesiones vencidas).
- Picos: lun 21:18 Panamá 366/min (7 IP), 2 minutos de solicitudes de dinero y avisos que se detuvieron solos, no es bucle;
  jue 24 07:29 Panamá 143/min desde 1 IP = el resumen diario de almacén (cron), normal.
- Vercel: aviso `url.parse()` (62 desde el lun, inofensivo) y 2 «Push falló 410» en el resumen diario: un celular que ya no
  acepta avisos. El código ya borra esas suscripciones vencidas (`push.ts`, 404/410), no hay nada que arreglar. 0 despliegues fallidos.
- Cambios de otras sesiones: Producción en 7 etapas, reservas con vencimiento (correo y aviso diario), selfie de Ponchar con la
  cámara en pantalla. No se ve más tráfico por ellos.
- CPU de Vercel: 3 h 13 m el lun 21 (ver revisión del 21). Próxima captura a mediados de enero.

### 28 dic 2026 (revisión del lunes; cubre vie 25 05:00 → lun 28 22:37 UTC)
| Día (24 h hasta ~16:35 Panamá) | Consultas | Fotos (HIT) | `save_quote` | `profiles` | `projects` | Taller | ledger / payroll |
|---|---|---|---|---|---|---|---|
| Vie 25 (Navidad) | 1,139 | 178 (92 %) | 0 | 221 | 31 | 0 | 46 / 32 |
| Lun 28 | 5,811 | 481 (73 %) | 0 | 804 | 264 | 19 | 17 / 10 |
- Sáb 26 y dom 27 sin medir. Semana entre fiestas: tráfico a ~40 % de lo normal. Sin 5xx; 4 respuestas 4xx.
- Picos: 10:43 Panamá 166/min desde 1 IP de Vercel, repartidas en ~12 pantallas (inspecciones, entregas, clientes);
  alguien abriendo fichas seguidas, no un bucle. 10:13 Panamá 128/min (41 IP), normal.
- Vercel: `url.parse()` (22, inofensivo) y otra vez «Push falló 410» en el resumen diario, de la **misma persona** con otra
  suscripción (el 24 era `dXCf…`, hoy `dyOe…`): su celular se vuelve a suscribir y la suscripción vence. La app ya borra cada una
  al fallar; nada que arreglar. Si se repite, conviene preguntarle a esa persona si le llegan los avisos. 0 despliegues fallidos.
- Cambios de otras sesiones: Solicitudes de dinero dentro de la app (en prueba), Ponchar sin conexión no pierde la ponchada,
  `/style-check` ya pide sesión. Sin efecto visible en el tráfico.

### 31 dic 2026 (revisión del jueves; cubre lun 28 23:30 → jue 31 22:37 UTC)
| Día (24 h hasta ~16:35 Panamá) | Consultas | Fotos (HIT) | `save_quote` | `profiles` | `projects` | Taller | ledger / payroll |
|---|---|---|---|---|---|---|---|
| Mar 29 | 7,472 | 1,231 (85 %) | 0 | 972 | 271 | 62 | 119 / 34 |
| Mié 30 | 11,459 | 1,334 (85 %) | 0 | 1,477 | 222 | 22 | 226 / 276 |
| Jue 31 | 7,189 | 922 (88 %) | 0 | 830 | 175 | 42 | 133 / 248 |
- Semana entre fiestas, tráfico a ~50–70 % de lo normal. Sin 5xx en los tres días; 5 respuestas 4xx el 31. Las fotos siguen
  saliendo de la copia guardada en ~85–88 %.
- Picos (ninguno es bucle): mié 30 11:47 Panamá 304/min desde 1 IP de Vercel, un minuto de avisos de asistencia repartidos a
  varias personas; jue 31 08:28 Panamá **612/min** (21 IP) y 322 el minuto siguiente: ~35 fichas de proyecto abiertas en 2 min
  (proyectos, contratos, entregas, inspecciones) por gente distinta a la vez, al empezar el día. Cada ficha de proyecto hace ~15
  consultas; es el pico más alto visto, pero se calmó solo. Vigilar si se repite cada mañana.
- `payroll_entries` 248–276 el 30–31: cierre de la 2.ª quincena de diciembre.
- Vercel: solo `url.parse()` (46, inofensivo); 0 despliegues fallidos. Sin «Push falló» esta vez.
- Cambios de otras sesiones: seguro del personal y contratistas, Producción con la ficha como Taller, ajustes de inventario con
  aprobación, reglamento de contratistas. Sin efecto visible en el tráfico.

### 1 ene 2027 — arreglo (Carlos dijo sí)
- **Vie 1 ene:** 370 consultas (feriado), sin 5xx. **Error nuevo:** el cron diario `/api/almacen/resumen-diario` se pasó de
  30 s a las 07:29. Causa: el paso «calendario» escribía los cumpleaños en Google con el **año actual** como inicio; al cambiar
  el año cambió la huella de los ~40 cumpleaños y se reescribieron uno por uno (~0,6 s cada uno, ~25 s). El paso «push» quedó
  cortado (lo pendiente sale en la corrida siguiente) y no salió el correo del resumen.
- **Arreglo (`src/lib/google/calendar.ts`):** el inicio del cumpleaños usa un año fijo (2027). El evento se repite cada año igual,
  así que no cambia nada en el calendario; solo deja de reescribirse cada 1 de enero. Como hoy ya quedaron con 2027, este cambio
  no provoca ninguna reescritura.
