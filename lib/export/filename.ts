export type ExportExtension = "txt" | "docx";

const FALLBACK_SLUG = "venue";

function slugify(title: string): string {
  return title
    .normalize("NFC")
    .toLowerCase()
    .replace(new RegExp("[^\\p{L}\\p{M}\\p{N}\\s-]", "gu"), "")
    .replace(/[\s-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** `<slugified title>-guest-list.<ext>`; falls back to `venue` when nothing is left of the title. */
export function exportFilename(title: string, ext: ExportExtension): string {
  return `${slugify(title) || FALLBACK_SLUG}-guest-list.${ext}`;
}
