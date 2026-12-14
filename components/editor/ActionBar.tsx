import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

/*
 * D4/D5: one bar. At the bottom in portrait and on desktop; on a short landscape screen
 * ((orientation: landscape) and (max-height: 500px)) it becomes a vertical rail on the left.
 * Editor's root switches to flex-row with the same media query, and `order-first` moves the rail left.
 */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div
      role="toolbar"
      aria-label={t("editor.toolbar")}
      className="flex shrink-0 overflow-x-auto border-t bg-background pt-1 pr-[max(0.5rem,env(safe-area-inset-right))] pb-[calc(0.25rem+env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] [@media(orientation:landscape)_and_(max-height:500px)]:order-first [@media(orientation:landscape)_and_(max-height:500px)]:w-24 [@media(orientation:landscape)_and_(max-height:500px)]:overflow-x-hidden [@media(orientation:landscape)_and_(max-height:500px)]:overflow-y-auto [@media(orientation:landscape)_and_(max-height:500px)]:border-t-0 [@media(orientation:landscape)_and_(max-height:500px)]:border-r [@media(orientation:landscape)_and_(max-height:500px)]:pt-[max(0.25rem,env(safe-area-inset-top))] [@media(orientation:landscape)_and_(max-height:500px)]:pr-1 [@media(orientation:landscape)_and_(max-height:500px)]:pb-[max(0.25rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex w-max items-center gap-1 [@media(orientation:landscape)_and_(max-height:500px)]:my-auto [@media(orientation:landscape)_and_(max-height:500px)]:w-full [@media(orientation:landscape)_and_(max-height:500px)]:flex-col">
        {children}
      </div>
    </div>
  );
}

type BarButtonProps = {
  icon: IconSvgElement;
  label: string;
  onClick: () => void;
  destructive?: boolean;
};

/** An icon over a text label, at least 56×64 px. */
export function BarButton({ icon, label, onClick, destructive }: BarButtonProps) {
  return (
    <Button
      type="button"
      variant={destructive ? "destructive" : "ghost"}
      onClick={onClick}
      className="h-14 min-w-16 flex-col gap-0.5 rounded-2xl px-2 text-xs [@media(orientation:landscape)_and_(max-height:500px)]:w-full"
    >
      <HugeiconsIcon icon={icon} strokeWidth={2} className="size-6" aria-hidden />
      {label}
    </Button>
  );
}
