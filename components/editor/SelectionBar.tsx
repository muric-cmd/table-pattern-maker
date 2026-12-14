import {
  Delete02Icon,
  PencilEdit02Icon,
  RotateClockwiseIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { t } from "@/lib/i18n";
import type { ObjectKind } from "@/lib/pattern/schema";
import { BarButton } from "./ActionBar";

type Props = {
  /** The selected object's kind, or "room" for the room floor. */
  kind: ObjectKind | "room";
  onEdit: () => void;
  onRotate: () => void;
  onDelete: () => void;
  onDone: () => void;
};

/** The bar's contents while something is selected (D4). */
export function SelectionBar({ kind, onEdit, onRotate, onDelete, onDone }: Props) {
  const done = <BarButton icon={Tick02Icon} label={t("editor.done")} onClick={onDone} />;
  if (kind === "room") {
    return (
      <>
        <p className="max-w-56 px-2 text-sm text-muted-foreground [@media(orientation:landscape)_and_(max-height:500px)]:py-2 [@media(orientation:landscape)_and_(max-height:500px)]:text-center [@media(orientation:landscape)_and_(max-height:500px)]:text-xs">
          {t("editor.roomHint")}
        </p>
        {done}
      </>
    );
  }
  return (
    <>
      {kind === "area" && <BarButton icon={PencilEdit02Icon} label={t("editor.edit")} onClick={onEdit} />}
      {kind !== "round" && (
        <BarButton icon={RotateClockwiseIcon} label={t("editor.rotate")} onClick={onRotate} />
      )}
      <BarButton icon={Delete02Icon} label={t("editor.delete")} onClick={onDelete} destructive />
      {done}
    </>
  );
}
