import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** A token no pattern can have, so the ping touches no real data. */
const PING_TOKEN = "keep-alive";

function reply(ok: boolean): Response {
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}

/**
 * Q38: a daily Vercel Cron ping (`vercel.json`) so Supabase Free doesn't pause the prod project.
 * Public, no secret: it does exactly what any visitor to `/v/<bad-token>` already does. Errors are never echoed.
 */
export async function GET(): Promise<Response> {
  await connection();
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("get_shared_pattern", { p_token: PING_TOKEN });
    if (error) console.error("Keep-alive ping failed", { code: error.code });
    return reply(!error);
  } catch {
    console.error("Keep-alive ping threw");
    return reply(false);
  }
}
