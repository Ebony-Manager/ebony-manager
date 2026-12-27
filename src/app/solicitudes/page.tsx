import type { Metadata } from "next";

import { getMyMoney, resolveMoneyWho } from "@/services/money-app";
import { RequestsApp, RequestsLogin } from "./requests-app";

// Solicitudes de dinero por el enlace único que se comparte (contratistas y quien no tiene Ponchar): cédula, celular y un
// código al correo de la ficha. Quien tiene Ponchar entra por ahí (m/[token]/solicitudes), sin código.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Solicitudes · Ebony", robots: { index: false, follow: false } };

export default async function SolicitudesPage() {
  const who = await resolveMoneyWho(null);
  return who ? <RequestsApp money={await getMyMoney(who)} token={null} /> : <RequestsLogin />;
}
