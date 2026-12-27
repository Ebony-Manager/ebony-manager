import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requireProfile } from "@/lib/auth/dal";
import { getMyMoney, resolveMoneyWho } from "@/services/money-app";
import { RequestsApp } from "../../solicitudes/requests-app";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Solicitudes · Ebony", robots: { index: false, follow: false } };

export default async function PoncharSolicitudesPage() {
  await requireProfile();
  const who = await resolveMoneyWho("me");
  if (!who) redirect("/ponchar");
  return <RequestsApp money={await getMyMoney(who)} token="me" base="/ponchar" />;
}
