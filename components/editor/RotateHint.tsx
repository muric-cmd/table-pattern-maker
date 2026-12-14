import { Cancel01Icon, SmartPhoneLandscapeIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

const STORAGE_KEY = "tpm.rotateHintDismissed";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function dismiss() {
  try {
    localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // Storage can be blocked (private mode); the hint then hides for this page only.
  }
  hiddenForPage = true;
  listeners.forEach((listener) => listener());
}

let hiddenForPage = false;

/** Portrait-only tip (FR-12). The server snapshot says "dismissed", so nothing renders before hydration. */
export function RotateHint() {
  const dismissed = useSyncExternalStore(
    subscribe,
    () => hiddenForPage || isDismissed(),
    () => true,
  );
  if (dismissed) return null;
  return (
    <div className="absolute inset-x-2 top-2 z-10 hidden items-center gap-2 rounded-2xl border bg-background/95 py-1 pr-1 pl-3 text-sm shadow-sm portrait:flex">
      <HugeiconsIcon icon={SmartPhoneLandscapeIcon} strokeWidth={2} className="size-5 shrink-0" aria-hidden />
      <p className="flex-1">{t("editor.rotateHint")}</p>
      <Button type="button" variant="ghost" onClick={dismiss} className="h-11 gap-1.5 px-3 text-sm">
        <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" aria-hidden />
        {t("editor.close")}
      </Button>
    </div>
  );
}
