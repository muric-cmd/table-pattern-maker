import { FullScreenIcon, ZoomInIcon, ZoomOutIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

type Props = { onZoomIn: () => void; onZoomOut: () => void; onFit: () => void };

function ZoomButton({ icon, label, onClick }: { icon: IconSvgElement; label: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      className="h-11 justify-start gap-1.5 bg-background/95 px-3 text-sm shadow-sm"
    >
      <HugeiconsIcon icon={icon} strokeWidth={2} className="size-5" aria-hidden />
      {label}
    </Button>
  );
}

/** +/−/Fit, floating at the bottom-right of the canvas (also in readOnly). */
export function ZoomControls({ onZoomIn, onZoomOut, onFit }: Props) {
  return (
    <div className="absolute right-2 bottom-2 z-10 flex flex-col gap-2">
      <ZoomButton icon={ZoomInIcon} label={t("editor.zoomIn")} onClick={onZoomIn} />
      <ZoomButton icon={ZoomOutIcon} label={t("editor.zoomOut")} onClick={onZoomOut} />
      <ZoomButton icon={FullScreenIcon} label={t("editor.fit")} onClick={onFit} />
    </div>
  );
}
