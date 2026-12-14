import { readFileSync } from "node:fs";
import path from "node:path";

export type TestUser = "A" | "B";

type E2EEnv = {
  url: string;
  key: string;
  users: Record<TestUser, { email: string; password: string }>;
};

const KEYS = [
  "E2E_SUPABASE_URL",
  "E2E_SUPABASE_KEY",
  "E2E_USER_A_EMAIL",
  "E2E_USER_A_PASSWORD",
  "E2E_USER_B_EMAIL",
  "E2E_USER_B_PASSWORD",
] as const;

const ENV_FILE = ".env.test.local";

function loadEnvFile(): void {
  try {
    process.loadEnvFile(path.resolve(ENV_FILE));
  } catch {
    // A missing file is reported below as missing keys.
  }
}

// The dev project URL is the public one declared in .env.local.example.
function devProjectUrl(): string {
  const example = readFileSync(path.resolve(".env.local.example"), "utf8");
  const match = /^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m.exec(example);
  if (!match) throw new Error("NEXT_PUBLIC_SUPABASE_URL is missing from .env.local.example.");
  return match[1].trim();
}

let cached: E2EEnv | undefined;

export function e2eEnv(): E2EEnv {
  if (cached) return cached;
  loadEnvFile();
  const missing = KEYS.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `E2E login needs ${missing.join(", ")} in ${ENV_FILE} (see docs/SETUP.md §6).`,
    );
  }
  const env = Object.fromEntries(KEYS.map((key) => [key, process.env[key] ?? ""])) as Record<
    (typeof KEYS)[number],
    string
  >;
  const devUrl = devProjectUrl();
  if (env.E2E_SUPABASE_URL !== devUrl) {
    throw new Error(
      `E2E_SUPABASE_URL must be the dev project (${devUrl}). Refusing to run against another project.`,
    );
  }
  cached = {
    url: env.E2E_SUPABASE_URL,
    key: env.E2E_SUPABASE_KEY,
    users: {
      A: { email: env.E2E_USER_A_EMAIL, password: env.E2E_USER_A_PASSWORD },
      B: { email: env.E2E_USER_B_EMAIL, password: env.E2E_USER_B_PASSWORD },
    },
  };
  return cached;
}
