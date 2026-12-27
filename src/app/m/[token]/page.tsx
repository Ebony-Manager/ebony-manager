import type { Metadata } from "next";

import { getEbonyPhone, getPunchContext, resolveAccess } from "@/services/punch-app";
import { moneyOpenFor } from "@/services/money-app";
import { LeftoverPunches, PunchApp } from "./punch-app";

// Mi espacio · Ponchar: la app del personal. Se entra con el enlace personal que manda Personal (sin Google ni
// contraseña). Ver la migración 20261214120000_ponchar_app.sql.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  // Su propio manifiesto: instalada en el celular, abre siempre con su enlace.
  return { title: "Ponchar · Ebony", manifest: `/m/${token}/manifest.webmanifest`, robots: { index: false, follow: false } };
}

export default async function MiEspacioPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const employee = await resolveAccess(token);
  if (!employee)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-center">
        <h1 className="text-xl font-semibold text-foreground">Este enlace ya no sirve</h1>
        <p className="max-w-xs text-sm text-muted-foreground">Pide en la oficina tu enlace nuevo para ponchar.</p>
        <LeftoverPunches phone={await getEbonyPhone()} />
      </main>
    );
  const [ctx, phone, requests] = await Promise.all([getPunchContext(employee.id), getEbonyPhone(), moneyOpenFor(employee.id)]);
  return <PunchApp token={token} employeeId={employee.id} phone={phone} name={employee.name} photoUrl={employee.photoUrl} birthday={employee.birthday} ctx={ctx} requests={requests} />;
}
