import { describe, expect, it } from "vitest";
import { exportFilename } from "./filename";

describe("exportFilename()", () => {
  it.each([
    ["Ana's 18th!", "pdf", "anas-18th-guest-list.pdf"],
    ["Рођендан", "pdf", "рођендан-guest-list.pdf"],
    ["", "pdf", "venue-guest-list.pdf"],
    ["???", "pdf", "venue-guest-list.pdf"],
    ["  A  /  B ", "xlsx", "a-b-guest-list.xlsx"],
    ["My venue", "xlsx", "my-venue-guest-list.xlsx"],
    ["--Ana -- Marko--", "pdf", "ana-marko-guest-list.pdf"],
    ["Đorđe Čavić", "pdf", "đorđe-čavić-guest-list.pdf"],
  ] as const)("%j → %s", (title, ext, expected) => {
    expect(exportFilename(title, ext)).toBe(expected);
  });

  it("NFC-normalises decomposed letters", () => {
    expect(exportFilename("Café", "pdf")).toBe("café-guest-list.pdf");
  });
});
