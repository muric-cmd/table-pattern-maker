type SupabaseEnv = { url: string; publishableKey: string };

// Direct `process.env.NEXT_PUBLIC_*` reads so Next inlines them into the browser bundle.
export function supabaseEnv(): SupabaseEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. " +
        "Copy .env.local.example to .env.local (see docs/SETUP.md).",
    );
  }
  return { url, publishableKey };
}
