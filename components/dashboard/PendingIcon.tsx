import { Loading03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

type Props = { pending: boolean; icon?: IconSvgElement };

// Shows a spinner while an action runs, otherwise the button's own icon (if any).
export function PendingIcon({ pending, icon }: Props) {
  const shown = pending ? Loading03Icon : icon;
  if (!shown) return null;
  return (
    <HugeiconsIcon
      icon={shown}
      strokeWidth={2}
      className={pending ? "size-5 animate-spin" : "size-5"}
      aria-hidden
    />
  );
}
