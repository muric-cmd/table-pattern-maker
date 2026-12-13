/** Joins lines with `\n` and ends the text with a single trailing newline. */
export function toTxt(lines: string[]): string {
  return `${lines.join("\n")}\n`;
}
