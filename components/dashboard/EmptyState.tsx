import { t } from "@/lib/i18n";

export function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-center">
      <h2 className="font-heading text-xl font-semibold">{t("dashboard.empty.title")}</h2>
      <p className="max-w-xs text-muted-foreground">{t("dashboard.empty.hint")}</p>
    </div>
  );
}
