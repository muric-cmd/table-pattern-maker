import {
  BrickWallIcon,
  CircleIcon,
  RectangleHorizontalIcon,
  SquareDashedIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import { t, type MessageKey } from "@/lib/i18n";
import type { ObjectKind } from "@/lib/pattern/schema";
import { BarButton } from "./ActionBar";

const ADD_BUTTONS: { kind: ObjectKind; icon: IconSvgElement; label: MessageKey }[] = [
  { kind: "round", icon: CircleIcon, label: "editor.add.round" },
  { kind: "rect", icon: RectangleHorizontalIcon, label: "editor.add.rect" },
  { kind: "wall", icon: BrickWallIcon, label: "editor.add.wall" },
  { kind: "area", icon: SquareDashedIcon, label: "editor.add.area" },
];

/** The bar's contents when nothing is selected. */
export function Toolbar({ onAdd }: { onAdd: (kind: ObjectKind) => void }) {
  return ADD_BUTTONS.map(({ kind, icon, label }) => (
    <BarButton key={kind} icon={icon} label={t(label)} onClick={() => onAdd(kind)} />
  ));
}
