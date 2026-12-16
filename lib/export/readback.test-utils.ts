// Reads exported files back for assertions. Shared by Vitest and Playwright (e2e/export.spec.ts),
// so it only uses relative imports.
import JSZip from "jszip";

type PdfTextItem = { str: string; hasEOL: boolean };

function pageLines(items: PdfTextItem[]): string[] {
  const lines: string[] = [];
  let line = "";
  for (const item of items) {
    line += item.str;
    if (item.hasEOL) {
      lines.push(line.trim());
      line = "";
    }
  }
  lines.push(line.trim());
  return lines.filter(Boolean);
}

/** The PDF's text per page, one entry per visual line in reading order (pdfjs legacy build, which runs in Node). */
export async function readPdfPages(bytes: Uint8Array): Promise<string[][]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const pdf = await task.promise;
  const pages: string[][] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const content = await (await pdf.getPage(n)).getTextContent();
    pages.push(pageLines(content.items as PdfTextItem[]));
  }
  await task.destroy();
  return pages;
}

export type XlsxReadback = {
  sheetNames: string[];
  /** Column A by row: index 0 is row 1. Missing or empty rows are "". */
  columnA: string[];
  /** The raw XML of the first sheet (to check for `<f>` formula elements). */
  sheetXml: string;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, name: string) => {
    if (name.startsWith("#x") || name.startsWith("#X")) return String.fromCodePoint(parseInt(name.slice(2), 16));
    if (name.startsWith("#")) return String.fromCodePoint(parseInt(name.slice(1), 10));
    return ENTITIES[name.toLowerCase()];
  });
}

function textOf(xml: string): string {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1])).join("");
}

function attr(attrs: string, name: string): string | undefined {
  return new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1];
}

/** Unzips an .xlsx and returns its sheet names and the strings in column A of the first sheet. */
export async function readXlsx(bytes: Uint8Array): Promise<XlsxReadback> {
  const zip = await JSZip.loadAsync(bytes);
  const read = async (path: string) => (await zip.file(path)?.async("string")) ?? "";
  const workbook = await read("xl/workbook.xml");
  const sheetNames = [...workbook.matchAll(/<sheet\b([^>]*)\/?>/g)].map((m) => decodeXml(attr(m[1], "name") ?? ""));
  const shared = [...(await read("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
  const sheetXml = await read("xl/worksheets/sheet1.xml");

  const columnA: string[] = [];
  for (const m of sheetXml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const ref = /^A(\d+)$/.exec(attr(m[1], "r") ?? "");
    if (!ref) continue;
    const body = m[2] ?? "";
    const type = attr(m[1], "t");
    const value = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
    let text = "";
    if (type === "s" && value !== undefined) text = shared[Number(value)] ?? "";
    else if (type === "inlineStr") text = textOf(body);
    else if (value !== undefined) text = decodeXml(value);
    columnA[Number(ref[1]) - 1] = text;
  }
  return { sheetNames, columnA: Array.from(columnA, (v) => v ?? ""), sheetXml };
}
