import { t } from "@/lib/i18n";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

// Relative up to 7 days, then a short date. A future time (clock skew) counts as "just now".
export function editedLabel(updatedAt: Date, now: Date): string {
  const elapsed = now.getTime() - updatedAt.getTime();
  if (elapsed < MINUTE) return t("dashboard.edited.justNow");
  if (elapsed < HOUR) return plural(Math.floor(elapsed / MINUTE), "minute");
  if (elapsed < DAY) return plural(Math.floor(elapsed / HOUR), "hour");
  if (elapsed < 2 * DAY) return t("dashboard.edited.yesterday");
  if (elapsed < 7 * DAY) return t("dashboard.edited.days", { n: Math.floor(elapsed / DAY) });
  return t("dashboard.edited.date", { date: dateFormat.format(updatedAt) });
}

function plural(n: number, unit: "minute" | "hour"): string {
  if (n === 1) return t(`dashboard.edited.${unit}`);
  return t(`dashboard.edited.${unit}s`, { n });
}
