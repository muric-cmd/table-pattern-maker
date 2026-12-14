import { t } from "@/lib/i18n";
import type { PatternObject } from "@/lib/pattern/schema";

export type DeleteMessage = { title: string; description?: string };

function guestLine(n: number): string | undefined {
  if (n === 0) return undefined;
  return n === 1 ? t("editor.delete.guest") : t("editor.delete.guests", { n });
}

/** The confirm dialog text for deleting `obj` (D11). */
export function deleteMessage(obj: PatternObject): DeleteMessage {
  switch (obj.kind) {
    case "wall":
      return { title: t("editor.delete.wall") };
    case "area":
      return { title: t("editor.delete.area", { label: obj.label }) };
    default: {
      const title = obj.name
        ? t("editor.delete.tableNamed", { number: obj.number, name: obj.name })
        : t("editor.delete.table", { number: obj.number });
      const description = guestLine(obj.guests.length);
      return description ? { title, description } : { title };
    }
  }
}
