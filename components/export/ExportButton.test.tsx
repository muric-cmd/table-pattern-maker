import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadBlob } from "@/lib/export/download";
import { prdDoc } from "@/lib/export/fixtures.test-utils";
import { buildPdfBlob } from "@/lib/export/pdf";
import { buildXlsxBlob, type XlsxRow } from "@/lib/export/xlsx";
import { ExportButton } from "./ExportButton";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/export/download", () => ({ downloadBlob: vi.fn() }));
vi.mock("@/lib/export/pdf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/export/pdf")>()),
  buildPdfBlob: vi.fn(async () => new Blob(["pdf"])),
}));
vi.mock("@/lib/export/xlsx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/export/xlsx")>()),
  buildXlsxBlob: vi.fn(async () => new Blob(["xlsx"])),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function setup(includeNotes = true) {
  render(<ExportButton doc={prdDoc} title="Birthday" includeNotes={includeNotes} />);
  fireEvent.click(screen.getByRole("button", { name: "Export" }));
  return screen.getByRole("dialog");
}

function choice(name: "PDF file" | "Excel file"): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(name) });
}

function xlsxTexts(): string[] {
  const rows = vi.mocked(buildXlsxBlob).mock.calls[0][0] as XlsxRow[];
  return rows.map((row) => String(row[0]?.value ?? ""));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("ExportButton", () => {
  it("opens a sheet with both choices, each with a hint", () => {
    const dialog = setup();
    expect(screen.getByRole("heading", { name: "Download guest list" })).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Choose a file type.");
    expect(choice("PDF file")).toHaveTextContent("Best for printing and sharing");
    expect(choice("Excel file")).toHaveTextContent("Opens in Excel or Google Sheets");
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("downloads <slug>-guest-list.pdf and closes the sheet", async () => {
    setup();
    fireEvent.click(choice("PDF file"));
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), "birthday-guest-list.pdf"));
    expect(buildPdfBlob).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("downloads <slug>-guest-list.xlsx", async () => {
    setup();
    fireEvent.click(choice("Excel file"));
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), "birthday-guest-list.xlsx"));
    expect(xlsxTexts()[0]).toBe("Birthday");
  });

  it("passes includeNotes through", async () => {
    setup(true);
    fireEvent.click(choice("Excel file"));
    await waitFor(() => expect(buildXlsxBlob).toHaveBeenCalled());
    expect(xlsxTexts()).toContain("- Ana (vegetarian)");
    cleanup();
    vi.clearAllMocks();

    setup(false);
    fireEvent.click(choice("Excel file"));
    await waitFor(() => expect(buildXlsxBlob).toHaveBeenCalled());
    expect(xlsxTexts()).toContain("- Ana");
    expect(xlsxTexts().join("\n")).not.toContain("vegetarian");
  });

  it("disables both choices and shows Preparing… while the file is built", async () => {
    const pending = deferred<Blob>();
    vi.mocked(buildPdfBlob).mockReturnValueOnce(pending.promise);
    setup();
    fireEvent.click(choice("PDF file"));
    await waitFor(() => expect(choice("PDF file")).toBeDisabled());
    expect(choice("Excel file")).toBeDisabled();
    expect(choice("PDF file")).toHaveTextContent("Preparing…");
    fireEvent.click(choice("Excel file"));
    expect(buildXlsxBlob).not.toHaveBeenCalled();

    pending.resolve(new Blob(["pdf"]));
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1));
  });

  it("shows one toast and keeps the sheet open when the build fails", async () => {
    const pending = deferred<Blob>();
    vi.mocked(buildPdfBlob).mockReturnValueOnce(pending.promise);
    setup();
    fireEvent.click(choice("PDF file"));
    pending.reject(new Error("boom"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith("Couldn't create the file. Try again.");
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await waitFor(() => expect(choice("PDF file")).toBeEnabled());
    expect(choice("Excel file")).toBeEnabled();
    expect(choice("PDF file")).not.toHaveTextContent("Preparing…");
  });
});
