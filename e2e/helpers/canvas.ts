import type { Page, TestInfo } from "@playwright/test";

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

type DocObject = { id: string; kind: string; x: number; y: number; w: number; h: number; noSpace?: boolean };
export type Doc = { room: { w: number; h: number }; objects: DocObject[] };

type KonvaNode = { getClientRect(): Rect; x(): number; y(): number; find(selector: string): KonvaText[] };
type KonvaText = { text(): string };
type KonvaStage = KonvaNode & {
  findOne(selector: string): KonvaNode | undefined;
  container(): HTMLElement;
  scaleX(): number;
};
type KonvaGlobal = { stages: KonvaStage[] };

declare global {
  interface Window {
    __konva?: unknown;
  }
}

export function isTouch(testInfo: TestInfo): boolean {
  return testInfo.project.use.hasTouch === true;
}

export async function readDoc(page: Page): Promise<Doc> {
  const text = await page.getByTestId("doc-json").textContent();
  return JSON.parse(text ?? "{}") as Doc;
}

export async function waitForStage(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const konva = window.__konva as KonvaGlobal | undefined;
    return (konva?.stages.length ?? 0) > 0 && konva?.stages[0].findOne("#room") !== undefined;
  });
}

/** The node's on-screen rect in page CSS pixels, or null when it isn't on the stage. */
export async function nodeRect(page: Page, id: string): Promise<Rect | null> {
  return page.evaluate((nodeId) => {
    const stage = (window.__konva as KonvaGlobal).stages[0];
    const node = stage.findOne(`#${nodeId}`);
    if (!node) return null;
    const r = node.getClientRect();
    const c = stage.container().getBoundingClientRect();
    return { x: c.left + r.x, y: c.top + r.y, width: r.width, height: r.height };
  }, id);
}

/** The text of every Konva Text node inside the node with this id (e.g. a table's number, name and "👤 n"). */
export async function nodeTexts(page: Page, id: string): Promise<string[]> {
  return page.evaluate((nodeId) => {
    const node = (window.__konva as KonvaGlobal).stages[0].findOne(`#${nodeId}`);
    return node ? node.find("Text").map((text) => text.text()) : [];
  }, id);
}

export async function mustRect(page: Page, id: string): Promise<Rect> {
  const rect = await nodeRect(page, id);
  if (!rect) throw new Error(`Konva node #${id} not found`);
  return rect;
}

export function centre(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

export async function stagePosition(page: Page): Promise<Point & { scale: number }> {
  return page.evaluate(() => {
    const stage = (window.__konva as KonvaGlobal).stages[0];
    return { x: stage.x(), y: stage.y(), scale: stage.scaleX() };
  });
}

export async function canvasRect(page: Page): Promise<Rect> {
  return page.evaluate(() => {
    const c = (window.__konva as KonvaGlobal).stages[0].container().getBoundingClientRect();
    return { x: c.left, y: c.top, width: c.width, height: c.height };
  });
}

export async function tapAt(page: Page, point: Point, touch: boolean): Promise<void> {
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}

async function touchDrag(page: Page, from: Point, to: Point, steps: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", p?: Point) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [],
    });
  await send("touchStart", from);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await send("touchMove", { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  }
  await send("touchEnd");
  await cdp.detach();
}

/** A real pointer drag: CDP touch events on touch projects, the mouse elsewhere. */
export async function dragFrom(page: Page, from: Point, to: Point, touch: boolean, steps = 12): Promise<void> {
  if (touch) {
    await touchDrag(page, from, to, steps);
    return;
  }
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
}
