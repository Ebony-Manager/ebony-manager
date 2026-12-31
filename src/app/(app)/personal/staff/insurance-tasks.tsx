"use client";

import * as React from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Check, ShieldPlus, X } from "lucide-react";

import type { InsuranceTask } from "@/types/insurance";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { contractorProfilePath, employeeProfilePath } from "@/lib/personal/paths";
import { formatDateCompact } from "@/lib/planilla/format";
import { EmployeeAvatar } from "../../planilla/employee-avatar";
import { ContractorAvatar } from "../../contratistas/contractor-avatar";
import { resolveInsuranceTaskAction } from "./actions";

/** A quién falta agregar al seguro (cumplió un mes) o sacar (se le dio de baja). Se queda hasta que la oficina lo marca. */
export function InsuranceTasks({ tasks, contractorPhotoUrls }: { tasks: InsuranceTask[]; contractorPhotoUrls: Record<string, string> }) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.staff) => t(lang, strings.staff[k]);
  const [busy, setBusy] = React.useState(false);

  async function resolve(id: string, done: boolean) {
    setBusy(true);
    try {
      const res = await resolveInsuranceTaskAction(id, done);
      if (res.ok) toast.success(tt("ins_saved"));
      else toast.error(res.error);
    } finally {
      setBusy(false);
    }
  }

  if (tasks.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 sm:p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <ShieldPlus className="size-4 text-primary" />
        {tt("ins_title")} ({tasks.length})
      </h2>
      <ul className="flex flex-col gap-3">
        {tasks.map((task) => {
          const add = task.kind === "alta";
          return (
            <li key={task.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center">
              <Link href={task.person === "employee" ? employeeProfilePath(task.personId) : contractorProfilePath(task.personId)} className="flex min-w-0 flex-1 items-center gap-3">
                {task.person === "employee" ? (
                  <EmployeeAvatar name={task.name} employeeId={task.personId} />
                ) : (
                  <ContractorAvatar name={task.name} photoUrl={contractorPhotoUrls[task.personId] ?? null} />
                )}
                <span className="min-w-0">
                  <span className="block text-sm font-medium break-words text-foreground">
                    {tt(add ? "ins_add" : "ins_remove")} {task.name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {tt(add ? "ins_add_why" : "ins_remove_why")}
                    {task.date && ` · ${tt(add ? "ins_started" : "ins_left")} ${formatDateCompact(lang, task.date)}`}
                  </span>
                </span>
              </Link>
              <div className="flex gap-2 max-sm:[&>*]:h-11 max-sm:[&>*]:flex-1">
                <ConfirmButton
                  tone="primary"
                  icon={Check}
                  label={tt(add ? "ins_added" : "ins_removed")}
                  confirmLabel={tt("ins_confirm")}
                  disabled={busy}
                  onConfirm={() => void resolve(task.id, true)}
                />
                <ConfirmButton
                  tone="primary"
                  icon={X}
                  label={tt(add ? "ins_not_needed" : "ins_not_in")}
                  confirmLabel={tt("ins_confirm")}
                  disabled={busy}
                  onConfirm={() => void resolve(task.id, false)}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
