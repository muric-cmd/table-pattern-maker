// @vitest-environment node
import type { Content, ContentText, ContentUnorderedList, Node, NodeQueries } from "pdfmake/interfaces";
import { describe, expect, it } from "vitest";
import { docWith, round } from "@/lib/pattern/fixtures.test-utils";
import type { Guest } from "@/lib/pattern/schema";
import { prdDoc, unicodeDoc } from "./fixtures.test-utils";
import { buildGuestBlocks, type GuestListOptions } from "./guestList";
import { buildPdfBlob, buildPdfDefinition } from "./pdf";
import { readPdfPages } from "./readback.test-utils";

const WITH_NOTES: GuestListOptions = { includeNotes: true };

function definition(doc = prdDoc, opts = WITH_NOTES) {
  return buildPdfDefinition(buildGuestBlocks(doc, opts), "Birthday");
}

function content(doc = prdDoc): Content[] {
  return definition(doc).content as Content[];
}

function texts(doc = prdDoc): ContentText[] {
  return content(doc).filter((c): c is ContentText => typeof c === "object" && "text" in c);
}

async function pdfPages(doc = prdDoc, opts = WITH_NOTES, title = "Birthday"): Promise<string[][]> {
  const blob = await buildPdfBlob(buildPdfDefinition(buildGuestBlocks(doc, opts), title));
  return readPdfPages(new Uint8Array(await blob.arrayBuffer()));
}

function guests(n: number): Guest[] {
  return Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `Guest ${i + 1}` }));
}

describe("buildPdfDefinition()", () => {
  it("uses A4 portrait, 40 pt margins, Roboto 11 pt and the title as metadata", () => {
    const def = definition();
    expect(def.pageSize).toBe("A4");
    expect(def.pageOrientation).toBe("portrait");
    expect(def.pageMargins).toBe(40);
    expect(def.defaultStyle).toMatchObject({ font: "Roboto", fontSize: 11 });
    expect(def.info?.title).toBe("Birthday");
  });

  it("starts with a bold 18 pt title", () => {
    expect(texts()[0]).toMatchObject({ text: "Birthday", bold: true, fontSize: 18 });
  });

  it("makes table headers and the total bold 13 pt, and the counts normal", () => {
    const byText = new Map(texts().map((c) => [c.text, c]));
    expect(byText.get("Table no. 1 (Family):")).toMatchObject({ bold: true, fontSize: 13 });
    expect(byText.get("Table no. 2:")).toMatchObject({ bold: true, fontSize: 13 });
    expect(byText.get("Total guests: 3")).toMatchObject({ bold: true, fontSize: 13 });
    expect(byText.get("Guests: 2")?.bold).toBeFalsy();
  });

  it("lists guests as a real bullet list without the leading '- '", () => {
    const lists = content().filter((c): c is ContentUnorderedList => typeof c === "object" && "ul" in c);
    expect(lists.map((l) => l.ul)).toEqual([["Ana (vegetarian)", "Marko"], ["Jovan"]]);
  });

  it("turns blank lines into spacing, not empty paragraphs", () => {
    expect(texts().some((c) => c.text === "")).toBe(false);
  });

  it("renders the footer as 'Page X of Y'", () => {
    const footer = definition().footer as (page: number, total: number) => ContentText;
    expect(footer(1, 2)).toMatchObject({ text: "Page 1 of 2", alignment: "center", fontSize: 9 });
  });

  it("breaks the page before a table header that would end a page", () => {
    const breakBefore = definition().pageBreakBefore as (node: Node, q: NodeQueries) => boolean;
    const node = (partial: Partial<Node>) => partial as Node;
    const queries = (following: Node[]): NodeQueries => ({
      getFollowingNodesOnPage: () => following,
      getNodesOnNextPage: () => [],
      getPreviousNodesOnPage: () => [],
    });
    expect(breakBefore(node({ headlineLevel: 1 }), queries([]))).toBe(true);
    expect(breakBefore(node({ headlineLevel: 1 }), queries([node({ text: "x" })]))).toBe(false);
    expect(breakBefore(node({}), queries([]))).toBe(false);
  });

  it("gives only the title and the total when there are no tables", () => {
    expect(texts(docWith([])).map((c) => c.text)).toEqual(["Birthday", "Total guests: 0"]);
  });
});

describe("buildPdfBlob()", () => {
  it("is a PDF", async () => {
    const blob = await buildPdfBlob(definition());
    expect(blob.type).toBe("application/pdf");
    const head = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()).slice(0, 4));
    expect(head).toBe("%PDF");
  });

  it("reads back the title and the §7 lines in order", async () => {
    const lines = (await pdfPages()).flat();
    const wanted = [
      "Birthday",
      "Table no. 1 (Family):",
      "Ana (vegetarian)",
      "Marko",
      "Guests: 2",
      "Table no. 2:",
      "Jovan",
      "Guests: 1",
      "Total guests: 3",
      "Page 1 of 1",
    ];
    expect(lines).toEqual(wanted);
  });

  it("has no notes when includeNotes is false", async () => {
    const lines = (await pdfPages(prdDoc, { includeNotes: false })).flat();
    expect(lines).toContain("Ana");
    expect(lines.join("\n")).not.toContain("vegetarian");
  });

  it("embeds a font that covers Serbian Latin and Cyrillic", async () => {
    const lines = (await pdfPages(unicodeDoc, WITH_NOTES, "Рођендан")).flat();
    expect(lines).toEqual(expect.arrayContaining(["Рођендан", "Table no. 1 (Рођендан):", "Đorđe Čavić"]));
  });

  it("never ends a page with a table header", async () => {
    const doc = docWith([1, 2, 3, 4].map((n) => ({ ...round(`t${n}`, n * 100, 0, n), guests: guests(13) })));
    const pages = await pdfPages(doc);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0].at(-1)).toBe(`Page 1 of ${pages.length}`);
    for (const page of pages) expect(page.at(-2)).not.toMatch(/^Table no\. /);
  });
});
