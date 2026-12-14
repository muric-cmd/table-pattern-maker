import { Link01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { t } from "@/lib/i18n";
import { DeleteDialog } from "./DeleteDialog";
import { EditedTime } from "./EditedTime";
import { RenameDialog } from "./RenameDialog";

export type PatternSummary = {
  id: string;
  title: string;
  updated_at: string;
  share_enabled: boolean;
};

export function PatternCard({ pattern }: { pattern: PatternSummary }) {
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-3xl border bg-card p-3 text-card-foreground">
      <Link
        href={`/patterns/${pattern.id}`}
        className="flex min-h-16 min-w-0 flex-col justify-center gap-1 rounded-2xl px-3 py-2 outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="truncate font-heading text-lg font-semibold">{pattern.title}</span>
        <EditedTime iso={pattern.updated_at} />
      </Link>
      {pattern.share_enabled && (
        <span className="mx-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground">
          <HugeiconsIcon icon={Link01Icon} strokeWidth={2} className="size-4" aria-hidden />
          {t("dashboard.linkOn")}
        </span>
      )}
      <div className="flex gap-2">
        <RenameDialog id={pattern.id} title={pattern.title} />
        <DeleteDialog id={pattern.id} title={pattern.title} />
      </div>
    </li>
  );
}
