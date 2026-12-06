import { getFormatter, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";

export default async function AuditPage() {
  const [t, f] = await Promise.all([getTranslations("admin"), getFormatter()]);
  const logs = await prisma.auditLog.findMany({ include: { actor: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <section aria-labelledby="audit-h">
      <h2 id="audit-h" className="text-lg font-bold">{t("audit.title")}</h2>
      <p className="text-sm text-slate-600">{t("audit.help")}</p>
      <div className="card mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="p-2 text-start">{t("audit.when")}</th><th className="p-2 text-start">{t("audit.who")}</th><th className="p-2 text-start">{t("audit.action")}</th><th className="p-2 text-start">{t("audit.entity")}</th><th className="p-2 text-start">{t("audit.data")}</th></tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-t border-slate-100 align-top">
                <td className="whitespace-nowrap p-2">{f.dateTime(l.createdAt, { dateStyle: "short", timeStyle: "medium" })}</td>
                <td className="p-2">{l.actor?.name ?? t("audit.system")}</td>
                <td className="p-2 font-mono text-xs">{l.action}</td>
                <td className="p-2 font-mono text-xs">{l.entity}:{l.entityId.slice(-8)}</td>
                <td className="max-w-xs truncate p-2 font-mono text-xs" title={JSON.stringify(l.data)}>{l.data ? JSON.stringify(l.data) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
