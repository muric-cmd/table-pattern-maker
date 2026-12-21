import { z } from "zod";
import { PatternDocSchema } from "./schema";
import { TitleSchema } from "./title";

/** The 0001 column default's shape: 18 random bytes, base64 with `+/` → `-_`, no padding (24 chars). */
export const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;
export const ShareTokenSchema = z.string().regex(SHARE_TOKEN_RE);

const TOKEN_BYTES = 18;

export type ShareState = { shareEnabled: boolean; shareToken: string; showNotes: boolean };

/** A new link token (144 bits from a CSPRNG), in exactly the DB default's format. Server Actions only. */
export function newShareToken(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
  const base64 = btoa(String.fromCharCode(...bytes));
  return base64.replace(/\+/g, "-").replace(/\//g, "_");
}

export function shareUrl(origin: string, token: string): string {
  return `${origin}/v/${token}`;
}

/** The `get_shared_pattern` RPC result. Notes are already stripped in SQL when `show_notes` is off. */
export const SharedPatternSchema = z
  .object({ title: TitleSchema, doc: PatternDocSchema, show_notes: z.boolean() })
  .transform(({ title, doc, show_notes }) => ({ title, doc, showNotes: show_notes }));

export type SharedPattern = z.output<typeof SharedPatternSchema>;
