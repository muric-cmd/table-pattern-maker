import { describe, expect, it } from "vitest";
import { exportFilename } from "./filename";

describe("exportFilename()", () => {
  it.each([
    ["Ana's 18th!", "txt", "anas-18th-guest-list.txt"],
    ["Рођендан", "txt", "рођендан-guest-list.txt"],
    ["", "txt", "venue-guest-list.txt"],
    ["???", "txt", "venue-guest-list.txt"],
    ["  A  /  B ", "docx", "a-b-guest-list.docx"],
    ["My venue", "docx", "my-venue-guest-list.docx"],
    ["--Ana -- Marko--", "txt", "ana-marko-guest-list.txt"],
    ["Đorđe Čavić", "txt", "đorđe-čavić-guest-list.txt"],
  ] as const)("%j → %s", (title, ext, expected) => {
    expect(exportFilename(title, ext)).toBe(expected);
  });

  it("NFC-normalises decomposed letters", () => {
    expect(exportFilename("Café", "txt")).toBe("café-guest-list.txt");
  });
});
