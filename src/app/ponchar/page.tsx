import type { Metadata } from "next";
import Link from "next/link";

import { requireProfile } from "@/lib/auth/dal";
import { getEbonyPhone, getPunchContext, resolveSelf } from "@/services/punch-app";
import { moneyOpenFor } from "@/services/money-app";
import { LeftoverPunches, PunchApp } from "../m/[token]/punch-app";

// Ponchar desde Ebony Manager (Carlos, 18 dic): la misma pantalla del enlace personal, con la sesión del usuario. Solo
// para quien tiene su enlace de ponchar activo (el botón sale en la barra del celular). Sin el menú de la app: es la
// pantalla del celular, con una flecha para volver.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ponchar · Ebony", robots: { index: false, follow: false } };

export default async function PoncharPage() {
  await requireProfile();
  const employee = await resolveSelf();
  if (!employee)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-center">
        <h1 className="text-xl font-semibold text-foreground">No tienes el ponchado activo</h1>
        <p className="max-w-xs text-sm text-muted-foreground">Pide en la oficina que te active el enlace para ponchar.</p>
        <LeftoverPunches phone={await getEbonyPhone()} />
        <Link href="/" className="text-sm font-medium text-primary hover:underline">Volver a Ebony Manager</Link>
      </main>
    );
  const [ctx, phone, requests] = await Promise.all([getPunchContext(employee.id), getEbonyPhone(), moneyOpenFor(employee.id)]);
  return <PunchApp token="me" backHref="/" employeeId={employee.id} phone={phone} name={employee.name} photoUrl={employee.photoUrl} birthday={employee.birthday} ctx={ctx} requests={requests} />;
}
