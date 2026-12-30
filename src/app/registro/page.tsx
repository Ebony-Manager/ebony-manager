import type { Metadata } from "next";

import { getEbonyPhone } from "@/services/punch-app";
import { getGroupLink } from "@/services/registration";
import { RegistrationApp } from "./registration-app";

// Registro de personal nuevo: un solo enlace para empleados y contratistas, sin usuario. Llega a la bandeja «Nuevos registros».
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Registro · Ebony", robots: { index: false, follow: false } };

export default async function RegistroPage() {
  const [phone, whatsapp] = await Promise.all([getEbonyPhone(), getGroupLink()]);
  return <RegistrationApp phone={phone} whatsapp={whatsapp} />;
}
