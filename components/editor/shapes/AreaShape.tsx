import { Rect, Text } from "react-konva";
import { t } from "@/lib/i18n";
import type { Area } from "@/lib/pattern/schema";
import { hatchPattern } from "../hatch";
import { COLORS, FONT, outline } from "./style";

type Props = { area: Area; selected: boolean; invalid: boolean };

const TAG_FONT = 10;
const TAG_WIDTH = 64;

/** A dashed light-grey area with its label. NO SPACE adds hatching and a "NO SPACE" tag (NFR-07). */
export function AreaShape({ area, selected, invalid }: Props) {
  const { w, h } = area;
  const line = outline(selected, invalid, { stroke: COLORS.muted, strokeWidth: 2 });
  const tagWidth = Math.max(Math.min(TAG_WIDTH, w - 8), 1);
  const fill = area.noSpace
    ? { fillPatternImage: hatchPattern(), fillPatternRepeat: "repeat" }
    : { fill: COLORS.areaFill };

  return (
    <>
      <Rect
        width={w}
        height={h}
        {...fill}
        {...line}
        dash={selected || invalid ? undefined : [8, 6]}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
      />
      {area.noSpace && (
        <>
          <Rect x={4} y={4} width={tagWidth} height={TAG_FONT + 6} fill={COLORS.tagFill} cornerRadius={3} listening={false} />
          <Text
            x={4}
            y={7}
            width={tagWidth}
            text={t("editor.noSpaceTag")}
            fontSize={TAG_FONT}
            fontFamily={FONT}
            fontStyle="bold"
            fill={COLORS.ink}
            align="center"
            wrap="none"
            ellipsis
            listening={false}
            perfectDrawEnabled={false}
          />
        </>
      )}
      <Text
        x={4}
        y={0}
        width={Math.max(w - 8, 1)}
        height={h}
        text={area.label}
        fontSize={14}
        fontFamily={FONT}
        fontStyle="bold"
        fill={COLORS.ink}
        align="center"
        verticalAlign="middle"
        wrap="none"
        ellipsis
        listening={false}
        perfectDrawEnabled={false}
      />
    </>
  );
}
