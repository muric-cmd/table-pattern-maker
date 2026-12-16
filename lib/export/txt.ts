/**
 * The canonical PRD §7 text renderer. No export uses it any more (008: PDF + Excel), but the tests use it
 * as the oracle for the §7 format, so keep it.
 *
 * Joins lines with `\n` and ends the text with a single trailing newline.
 */
export function toTxt(lines: string[]): string {
  return `${lines.join("\n")}\n`;
}
