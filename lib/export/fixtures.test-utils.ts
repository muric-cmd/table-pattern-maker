import { area, docWith, rect, round, wall } from "@/lib/pattern/fixtures.test-utils";
import type { PatternDoc } from "@/lib/pattern/schema";

/** PRD §7, byte-for-byte. */
export const PRD_FIXTURE = `Table no. 1 (Family):
- Ana (vegetarian)
- Marko

Guests: 2

Table no. 2:
- Jovan

Guests: 1

Total guests: 3
`;

/** The doc behind PRD_FIXTURE. Table 2 is created first to prove sorting is by number, not creation order. */
export const prdDoc: PatternDoc = docWith([
  { ...round("t2", 300, 0, 2), guests: [{ id: "g3", name: "Jovan" }] },
  wall("w", 0, 400),
  area("a", 600, 300),
  {
    ...rect("t1", 0, 0, 1),
    name: "Family",
    guests: [
      { id: "g1", name: "Ana", note: "vegetarian" },
      { id: "g2", name: "Marko" },
    ],
  },
]);

/** Serbian Latin + Cyrillic names, to prove the embedded font and the encoding. */
export const unicodeDoc: PatternDoc = docWith([
  {
    ...round("t1", 0, 0, 1),
    name: "Рођендан",
    guests: [
      { id: "g1", name: "Đorđe Čavić" },
      { id: "g2", name: "Рођендан" },
    ],
  },
]);
