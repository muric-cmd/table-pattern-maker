import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState, type ComponentProps, type ComponentType, type ReactElement } from "react";
import { toast } from "sonner";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Area, PatternDoc, PatternObject, RectTable, RoundTable, Wall } from "@/lib/pattern/schema";
import { ROOM_ID, type CanvasProps } from "./canvasTypes";
import { Editor } from "./Editor";

const canvas = vi.hoisted(() => ({ props: null as CanvasProps | null }));
const sheetMounts = vi.hoisted(() => ({ count: 0 }));

vi.mock("./EditorCanvas", () => ({
  EditorCanvas: function StubCanvas(props: CanvasProps) {
    canvas.props = props;
    return <div data-testid="canvas-stub" />;
  },
}));

const loads = vi.hoisted(() => [] as Promise<unknown>[]);

// D10 lazy split: every next/dynamic part is a separate module load. Loading starts when Editor is
// imported and `beforeAll` waits for all of them, so no test depends on which one ran first.
vi.mock("next/dynamic", async () => {
  const { createElement, lazy, Suspense } = await import("react");
  return {
    default: <P extends object>(loader: () => Promise<ComponentType<P>>) => {
      let loaded: ComponentType<P> | null = null;
      const promise = loader().then((component) => {
        loaded = component;
        return { default: component };
      });
      loads.push(promise);
      const Lazy = lazy(() => promise);
      return function Dynamic(props: P) {
        if (loaded) return createElement(loaded, props);
        return createElement(Suspense, { fallback: null }, createElement(Lazy, props));
      };
    },
  };
});

vi.mock("./TableSheet", async (importOriginal) => {
  const { TableSheet } = await importOriginal<typeof import("./TableSheet")>();
  return {
    TableSheet: function CountedTableSheet(props: ComponentProps<typeof TableSheet>) {
      sheetMounts.count += 1;
      return <TableSheet {...props} />;
    },
  };
});

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const round: RoundTable = { id: "t1", kind: "round", x: 0, y: 0, w: 80, h: 80, number: 1, guests: [] };
const rect: RectTable = { id: "t2", kind: "rect", x: 300, y: 300, w: 120, h: 60, number: 2, guests: [] };
const wall: Wall = { id: "w1", kind: "wall", x: 600, y: 0, w: 200, h: 16 };
const area: Area = { id: "a1", kind: "area", x: 200, y: 0, w: 160, h: 100, label: "Band", noSpace: true };

function docWith(...objects: PatternObject[]): PatternDoc {
  return { version: 1, room: { w: 1000, h: 600 }, objects };
}

type HarnessProps = {
  initial: PatternDoc;
  readOnly?: boolean;
  onChange?: (doc: PatternDoc) => void;
  onTableTap?: (id: string) => void;
};

function Harness({ initial, readOnly, onChange, onTableTap }: HarnessProps) {
  const [doc, setDoc] = useState(initial);
  return (
    <Editor
      doc={doc}
      readOnly={readOnly}
      onTableTap={onTableTap}
      onChange={(next) => {
        onChange?.(next);
        setDoc(next);
      }}
    />
  );
}

function props(): CanvasProps {
  if (!canvas.props) throw new Error("canvas not rendered");
  return canvas.props;
}

/** Renders and waits for the lazy parts: the canvas, and in edit mode the toolbar and the (closed) table sheet. */
async function renderEditor(ui: ReactElement, readOnly = false) {
  const result = render(ui);
  await screen.findByTestId("canvas-stub");
  if (!readOnly) {
    await screen.findByRole("toolbar");
    await waitFor(() => expect(sheetMounts.count).toBeGreaterThan(0));
  }
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return result;
}

function tap(target: string | null) {
  act(() => props().onTap(target));
}

const ADD_BUTTONS = ["Round table", "Rect table", "Wall", "Area"];

function button(name: string) {
  return screen.getByRole("button", { name });
}

function queryButton(name: string) {
  return screen.queryByRole("button", { name });
}

describe("Editor", () => {
  beforeAll(async () => {
    await Promise.all(loads);
  });

  beforeEach(() => {
    canvas.props = null;
    vi.mocked(toast.error).mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the 4 add buttons in edit mode, each with an icon", async () => {
    await renderEditor(<Harness initial={docWith()} />);
    for (const name of ADD_BUTTONS) {
      expect(button(name).querySelector("svg"), name).not.toBeNull();
    }
  });

  it("renders no bar in readOnly", async () => {
    await renderEditor(<Harness initial={docWith(round)} readOnly />, true);
    expect(screen.queryByRole("toolbar")).toBeNull();
    for (const name of ADD_BUTTONS) expect(queryButton(name)).toBeNull();
    tap(round.id);
    expect(queryButton("Done")).toBeNull();
  });

  it("D10: edit mode loads the toolbar; readOnly never renders the edit-only parts", async () => {
    await renderEditor(<Harness initial={docWith(round)} />);
    expect(screen.getByRole("toolbar", { name: "Editor tools" })).toBeInTheDocument();
    cleanup();

    localStorage.removeItem("tpm.rotateHintDismissed");
    sheetMounts.count = 0;
    await renderEditor(<Harness initial={docWith(round)} readOnly />, true);
    tap(round.id);
    tap(round.id);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByRole("toolbar")).toBeNull();
    expect(screen.queryByText("Tip: turn your phone sideways for more space")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sheetMounts.count).toBe(0);
    expect(screen.getByRole("button", { name: "Fit" })).toBeInTheDocument();
  });

  it("adds a round table numbered 1, calls onChange once and switches the bar to the selection", async () => {
    const onChange = vi.fn();
    await renderEditor(<Harness initial={docWith()} onChange={onChange} />);
    fireEvent.click(button("Round table"));

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as PatternDoc;
    expect(next.objects).toHaveLength(1);
    expect(next.objects[0]).toMatchObject({ kind: "round", number: 1 });
    expect(props().selectedId).toBe(next.objects[0].id);
    expect(button("Delete")).toBeInTheDocument();
    expect(button("Done")).toBeInTheDocument();
    expect(queryButton("Round table")).toBeNull();
  });

  it("shows 'No free space' and adds nothing when the room is full", async () => {
    const onChange = vi.fn();
    const full: PatternDoc = {
      version: 1,
      room: { w: 300, h: 200 },
      objects: [{ ...area, x: 0, y: 0, w: 300, h: 200 }],
    };
    await renderEditor(<Harness initial={full} onChange={onChange} />);
    fireEvent.click(button("Rect table"));
    expect(onChange).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("No free space");
  });

  it("a rejected commit returns false, skips onChange and shows 'No room there'", async () => {
    const onChange = vi.fn();
    await renderEditor(<Harness initial={docWith(round, area)} onChange={onChange} />);
    let accepted = true;
    act(() => {
      accepted = props().onCommit({ type: "move", id: round.id, x: 220, y: 10 });
    });
    expect(accepted).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("No room there");
  });

  it("an accepted commit returns true and calls onChange with the new doc", async () => {
    const onChange = vi.fn();
    await renderEditor(<Harness initial={docWith(round, area)} onChange={onChange} />);
    let accepted = false;
    act(() => {
      accepted = props().onCommit({ type: "move", id: round.id, x: 500, y: 300 });
    });
    expect(accepted).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect((onChange.mock.calls[0][0] as PatternDoc).objects[0]).toMatchObject({ x: 500, y: 300 });
  });

  it("selecting does not call onChange or onTableTap; a second tap on the selected table calls onTableTap", async () => {
    const onChange = vi.fn();
    const onTableTap = vi.fn();
    await renderEditor(<Harness initial={docWith(round)} onChange={onChange} onTableTap={onTableTap} />);
    tap(round.id);
    expect(props().selectedId).toBe(round.id);
    expect(onTableTap).not.toHaveBeenCalled();
    tap(round.id);
    expect(onTableTap).toHaveBeenCalledWith(round.id);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("calls onTableTap on the first tap in readOnly", async () => {
    const onTableTap = vi.fn();
    await renderEditor(<Harness initial={docWith(round)} readOnly onTableTap={onTableTap} />, true);
    tap(round.id);
    expect(onTableTap).toHaveBeenCalledWith(round.id);
    expect(props().selectedId).toBeNull();
  });

  it("tapping outside the room or Done deselects", async () => {
    await renderEditor(<Harness initial={docWith(round)} />);
    tap(round.id);
    tap(null);
    expect(props().selectedId).toBeNull();
    tap(round.id);
    fireEvent.click(button("Done"));
    expect(props().selectedId).toBeNull();
    expect(button("Round table")).toBeInTheDocument();
  });

  it.each([
    ["round", round, ["Delete", "Done"], ["Rotate 90°", "Edit"]],
    ["rect", rect, ["Rotate 90°", "Delete", "Done"], ["Edit"]],
    ["wall", wall, ["Rotate 90°", "Delete", "Done"], ["Edit"]],
    ["area", area, ["Edit", "Rotate 90°", "Delete", "Done"], []],
  ] as const)("shows the %s selection actions", async (_kind, obj, present, absent) => {
    await renderEditor(<Harness initial={docWith(obj)} />);
    tap(obj.id);
    for (const name of present) expect(button(name).querySelector("svg"), name).not.toBeNull();
    for (const name of absent) expect(queryButton(name)).toBeNull();
  });

  it("selecting the room floor shows the hint and Done only", async () => {
    await renderEditor(<Harness initial={docWith(round)} />);
    tap(ROOM_ID);
    expect(props().selectedId).toBe(ROOM_ID);
    expect(screen.getByText("Drag the corner to resize the room")).toBeInTheDocument();
    expect(button("Done")).toBeInTheDocument();
    expect(queryButton("Delete")).toBeNull();
  });

  it("Rotate 90° commits rotate90 and a rejected rotate shows the toast", async () => {
    const onChange = vi.fn();
    const blocked: RectTable = { ...rect, x: 0, y: 0, w: 120, h: 40 };
    const neighbour: Wall = { ...wall, x: 0, y: 40, w: 200, h: 16 };
    await renderEditor(<Harness initial={docWith(blocked, neighbour)} onChange={onChange} />);
    tap(blocked.id);
    fireEvent.click(button("Rotate 90°"));
    expect(onChange).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("No room there");
  });

  it("Delete asks first: Cancel keeps the doc, Delete removes the object and clears the selection", async () => {
    const onChange = vi.fn();
    await renderEditor(<Harness initial={docWith(round, wall)} onChange={onChange} />);
    tap(round.id);

    fireEvent.click(button("Delete"));
    let dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Delete table 1?")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(props().selectedId).toBe(round.id);

    fireEvent.click(button("Delete"));
    dialog = screen.getByRole("alertdialog");
    const confirm = within(dialog).getByRole("button", { name: "Delete" });
    expect(confirm.querySelector("svg")).not.toBeNull();
    fireEvent.click(confirm);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect((onChange.mock.calls[0][0] as PatternDoc).objects.map((o) => o.id)).toEqual([wall.id]);
    expect(props().selectedId).toBeNull();
  });

  it("the second tap on a selected table opens the sheet and calls onTableTap", async () => {
    const onTableTap = vi.fn();
    await renderEditor(<Harness initial={docWith(round)} onTableTap={onTableTap} />);
    tap(round.id);
    expect(screen.queryByRole("dialog")).toBeNull();
    tap(round.id);
    expect(onTableTap).toHaveBeenCalledWith(round.id);
    expect(screen.getByRole("dialog", { name: "Table 1" })).toBeInTheDocument();
    expect(props().selectedId).toBe(round.id);
  });

  it("never opens the sheet in readOnly", async () => {
    const onTableTap = vi.fn();
    await renderEditor(<Harness initial={docWith(round)} readOnly onTableTap={onTableTap} />, true);
    tap(round.id);
    tap(round.id);
    expect(onTableTap).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes the sheet when its table is deleted from outside", async () => {
    const onChange = vi.fn();
    const { rerender } = await renderEditor(<Editor doc={docWith(round, rect)} onChange={onChange} />);
    tap(round.id);
    tap(round.id);
    expect(screen.getByRole("dialog", { name: "Table 1" })).toBeInTheDocument();
    rerender(<Editor doc={docWith(rect)} onChange={onChange} />);
    expect(screen.queryByRole("dialog", { name: "Table 1" })).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("clears the selection when the selected object disappears from the doc", async () => {
    const { rerender } = await renderEditor(<Editor doc={docWith(round)} onChange={vi.fn()} />);
    tap(round.id);
    expect(props().selectedId).toBe(round.id);
    rerender(<Editor doc={docWith()} onChange={vi.fn()} />);
    expect(props().selectedId).toBeNull();
    expect(button("Round table")).toBeInTheDocument();
  });
});
