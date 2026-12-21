import type { ObjectKind } from "@/lib/pattern/schema";
import { ActionBar } from "./ActionBar";
import { SelectionBar } from "./SelectionBar";
import { Toolbar } from "./Toolbar";

type Props = {
  /** The selected object's kind, "room" for the room floor, or undefined when nothing is selected. */
  selectedKind: ObjectKind | "room" | undefined;
  onAdd: (kind: ObjectKind) => void;
  onEdit: () => void;
  onRotate: () => void;
  onDelete: () => void;
  onDone: () => void;
};

/**
 * The edit-only bar (D4) as one lazily loaded unit (007 D10). The toolbar and the selection bar share one
 * chunk that loads with the editor, so the first selection never suspends the page.
 */
export function EditorBar({ selectedKind, onAdd, onEdit, onRotate, onDelete, onDone }: Props) {
  return (
    <ActionBar>
      {selectedKind ? (
        <SelectionBar kind={selectedKind} onEdit={onEdit} onRotate={onRotate} onDelete={onDelete} onDone={onDone} />
      ) : (
        <Toolbar onAdd={onAdd} />
      )}
    </ActionBar>
  );
}
