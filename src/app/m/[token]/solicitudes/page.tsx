import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getMyMoney, resolveMoneyWho } from "@/services/money-app";
import { RequestsApp } from "../../../solicitudes/requests-app";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return { title: "Solicitudes · Ebony", manifest: `/m/${token}/manifest.webmanifest`, robots: { index: false, follow: false } };
}

export default async function MisSolicitudesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const who = await resolveMoneyWho(token);
  if (!who) redirect(`/m/${token}`);
  return <RequestsApp money={await getMyMoney(who)} token={token} base={`/m/${token}`} />;
}
