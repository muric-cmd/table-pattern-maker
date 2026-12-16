import { Alert02Icon, CheckmarkCircle02Icon, Loading03Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import type { AutosaveStatus } from "@/lib/hooks/useAutosave";

type Props = { status: AutosaveStatus; onRetry: () => void };

/** FR-15: "Saved", "Saving…" (also during quiet retries) or "Not saved" + Retry. */
export function SaveIndicator({ status, onRetry }: Props) {
  return (
    <div role="status" aria-live="polite" className="flex min-h-11 min-w-0 items-center gap-2 text-sm">
      {status === "saved" && (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-4" aria-hidden />
          {t("save.saved")}
        </span>
      )}
      {(status === "pending" || status === "saving") && (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <HugeiconsIcon icon={Loading03Icon} strokeWidth={2} className="size-4 animate-spin" aria-hidden />
          {t("save.saving")}
        </span>
      )}
      {status === "error" && (
        <>
          <span className="flex items-center gap-1.5 font-medium text-destructive">
            <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-4" aria-hidden />
            {t("save.notSaved")}
          </span>
          <Button type="button" variant="outline" className="h-11 gap-2 px-3 text-base" onClick={onRetry}>
            <HugeiconsIcon icon={RefreshIcon} strokeWidth={2} className="size-5" aria-hidden />
            {t("save.retry")}
          </Button>
        </>
      )}
    </div>
  );
}
