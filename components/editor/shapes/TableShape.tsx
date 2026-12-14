import { Circle, Rect, Text } from "react-konva";
import { t } from "@/lib/i18n";
import type { Table } from "@/lib/pattern/schema";
import { COLORS, FONT, outline } from "./style";

type Props = { table: Table; selected: boolean; invalid: boolean };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Round or rect table: number (large), optional name (small, ellipsis) and "👤 n". */
export function TableShape({ table, selected, invalid }: Props) {
  const { w, h } = table;
  const line = outline(selected, invalid, { stroke: COLORS.ink, strokeWidth: 2 });
  const common = { fill: COLORS.tableFill, ...line, strokeScaleEnabled: false, perfectDrawEnabled: false };
  const big = clamp(Math.min(w, h) * 0.34, 12, 32);
  const small = clamp(big * 0.5, 9, 14);
  const inset = table.kind === "round" ? w * 0.15 : 4;
  const textWidth = Math.max(w - 2 * inset, 1);
  const lines = [
    { text: String(table.number), size: big, bold: true },
    ...(table.name ? [{ text: table.name, size: small, bold: false }] : []),
    { text: t("editor.guestCount", { n: table.guests.length }), size: small, bold: false },
  ];
  const total = lines.reduce((sum, l) => sum + l.size + 2, 0);
  let y = (h - total) / 2;

  return (
    <>
      {table.kind === "round" ? (
        <Circle x={w / 2} y={h / 2} radius={w / 2} {...common} />
      ) : (
        <Rect width={w} height={h} cornerRadius={8} {...common} />
      )}
      {lines.map((l, i) => {
        const node = (
          <Text
            key={i}
            x={inset}
            y={y}
            width={textWidth}
            text={l.text}
            fontSize={l.size}
            fontFamily={FONT}
            fontStyle={l.bold ? "bold" : "normal"}
            fill={l.bold ? COLORS.ink : COLORS.muted}
            align="center"
            wrap="none"
            ellipsis
            listening={false}
            perfectDrawEnabled={false}
          />
        );
        y += l.size + 2;
        return node;
      })}
    </>
  );
}
