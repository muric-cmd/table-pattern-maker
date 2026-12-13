import { z } from "zod";

export const DEFAULTS = {
  round: { w: 80, h: 80 },
  rect: { w: 120, h: 60 },
  wall: { w: 200, h: 16 },
  area: { w: 160, h: 100 },
} as const;

export const MIN = { table: 40, wallLength: 40, area: 40 } as const;
export const WALL_THICKNESS = 16;

export const ROOM = { minW: 300, minH: 200, maxW: 4000, maxH: 4000, defaultW: 1000, defaultH: 600 } as const;

export const LIMITS = {
  objects: 300,
  guestsPerTable: 50,
  guestName: 80,
  note: 200,
  tableName: 40,
  label: 40,
  maxTableNumber: 9999,
} as const;

const id = z.string().min(1);
const coord = z.number();

export const GuestSchema = z.strictObject({
  id,
  name: z.string().trim().min(1).max(LIMITS.guestName),
  note: z.string().trim().max(LIMITS.note).optional(),
});

const box = { id, x: coord, y: coord, w: coord, h: coord };

const table = {
  ...box,
  number: z.number().int().min(1).max(LIMITS.maxTableNumber),
  name: z.string().trim().max(LIMITS.tableName).optional(),
  guests: z.array(GuestSchema).max(LIMITS.guestsPerTable),
};

export const RoundTableSchema = z
  .strictObject({ ...table, kind: z.literal("round") })
  .refine((t) => t.w === t.h, { message: "A round table must have w === h", path: ["h"] });

export const RectTableSchema = z.strictObject({ ...table, kind: z.literal("rect") });

export const WallSchema = z.strictObject({ ...box, kind: z.literal("wall") });

export const AreaSchema = z.strictObject({
  ...box,
  kind: z.literal("area"),
  label: z.string().trim().min(1).max(LIMITS.label),
  noSpace: z.boolean(),
});

export const ObjectSchema = z.discriminatedUnion("kind", [RoundTableSchema, RectTableSchema, WallSchema, AreaSchema]);

export const RoomSchema = z.strictObject({
  w: z.number().min(ROOM.minW).max(ROOM.maxW),
  h: z.number().min(ROOM.minH).max(ROOM.maxH),
});

export const PatternDocSchema = z
  .strictObject({
    version: z.literal(1),
    room: RoomSchema,
    objects: z.array(ObjectSchema).max(LIMITS.objects),
  })
  .superRefine((doc, ctx) => {
    const ids = new Set<string>();
    const numbers = new Set<number>();
    doc.objects.forEach((obj, i) => {
      if (ids.has(obj.id)) ctx.addIssue({ code: "custom", message: "Duplicate object id", path: ["objects", i, "id"] });
      ids.add(obj.id);
      if (obj.kind !== "round" && obj.kind !== "rect") return;
      if (numbers.has(obj.number)) {
        ctx.addIssue({ code: "custom", message: "Duplicate table number", path: ["objects", i, "number"] });
      }
      numbers.add(obj.number);
    });
  });

export type Guest = z.infer<typeof GuestSchema>;
export type RoundTable = z.infer<typeof RoundTableSchema>;
export type RectTable = z.infer<typeof RectTableSchema>;
export type Table = RoundTable | RectTable;
export type Wall = z.infer<typeof WallSchema>;
export type Area = z.infer<typeof AreaSchema>;
export type PatternObject = z.infer<typeof ObjectSchema>;
export type ObjectKind = PatternObject["kind"];
export type Room = z.infer<typeof RoomSchema>;
export type PatternDoc = z.infer<typeof PatternDocSchema>;

export function isTable(obj: PatternObject): obj is Table {
  return obj.kind === "round" || obj.kind === "rect";
}

export function emptyDoc(): PatternDoc {
  return { version: 1, room: { w: ROOM.defaultW, h: ROOM.defaultH }, objects: [] };
}
