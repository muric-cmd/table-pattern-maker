import type { Content, Node, NodeQueries, TDocumentDefinitions } from "pdfmake/interfaces";
import { t } from "@/lib/i18n";
import { GUEST_PREFIX, type GuestBlock } from "./guestList";

export type PdfOptions = { pageOf?: (page: number, total: number) => string };

/** Space (pt) that one §7 blank line becomes. */
const GAP = 8;
const HEADING = { bold: true, fontSize: 13 } as const;
const TABLE_HEADER_LEVEL = 1;

function defaultPageOf(page: number, total: number): string {
  return t("export.pageOf", { page, total });
}

/** pdfmake content for the blocks: guest runs become one bullet list, blank lines become top margins. */
function blockContent(blocks: GuestBlock[]): Content[] {
  const content: Content[] = [];
  let gap = 0;
  let list: string[] | null = null;
  for (const block of blocks) {
    if (block.kind === "blank") {
      gap += GAP;
      list = null;
      continue;
    }
    const margin: [number, number, number, number] = [0, gap, 0, 0];
    gap = 0;
    if (block.kind === "guest") {
      const text = block.text.slice(GUEST_PREFIX.length);
      if (list) list.push(text);
      else content.push({ ul: (list = [text]), margin });
      continue;
    }
    list = null;
    if (block.kind === "tableHeader") content.push({ text: block.text, ...HEADING, headlineLevel: TABLE_HEADER_LEVEL, margin });
    else if (block.kind === "total") content.push({ text: block.text, ...HEADING, margin });
    else content.push({ text: block.text, margin });
  }
  return content;
}

/** A table header is never the last line on a page (pageBreakBefore, not `unbreakable`: one list may span pages). */
function breakBeforeLoneHeader(node: Node, queries: NodeQueries): boolean {
  return node.headlineLevel === TABLE_HEADER_LEVEL && queries.getFollowingNodesOnPage().length === 0;
}

/** The pdfmake document definition for the guest list: A4 portrait, bold title, "Page X of Y" footer. */
export function buildPdfDefinition(
  blocks: GuestBlock[],
  title: string,
  { pageOf = defaultPageOf }: PdfOptions = {},
): TDocumentDefinitions {
  return {
    info: { title },
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: 40,
    defaultStyle: { font: "Roboto", fontSize: 11 },
    content: [{ text: title, bold: true, fontSize: 18, margin: [0, 0, 0, 12] }, ...blockContent(blocks)],
    footer: (page: number, total: number) => ({
      text: pageOf(page, total),
      alignment: "center",
      fontSize: 9,
      color: "#666666",
      margin: [0, 12, 0, 0],
    }),
    pageBreakBefore: breakBeforeLoneHeader,
  };
}

type PdfMake = typeof import("pdfmake/build/pdfmake");

/** Builds the PDF in the browser. pdfmake and its Roboto fonts (~2 MB) load only here, on demand (NFR-05). */
export async function buildPdfBlob(definition: TDocumentDefinitions): Promise<Blob> {
  const [pdfMakeModule, vfsModule] = await Promise.all([
    import("pdfmake/build/pdfmake") as Promise<PdfMake & { default?: PdfMake }>,
    import("pdfmake/build/vfs_fonts"),
  ]);
  const pdfMake = pdfMakeModule.default ?? pdfMakeModule;
  pdfMake.addVirtualFileSystem(vfsModule.default);
  return pdfMake.createPdf(definition).getBlob();
}
