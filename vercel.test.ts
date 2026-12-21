import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type VercelConfig = { crons?: { path: string; schedule: string }[] };

function readVercelConfig(): VercelConfig {
  return JSON.parse(readFileSync(path.resolve("vercel.json"), "utf8")) as VercelConfig;
}

describe("vercel.json", () => {
  it("has exactly one cron, the keep-alive route", () => {
    const { crons } = readVercelConfig();
    expect(crons).toHaveLength(1);
    expect(crons?.[0].path).toBe("/api/keep-alive");
  });

  it("runs the cron at most once a day (fixed minute and hour, * for the rest)", () => {
    const schedule = readVercelConfig().crons?.[0].schedule ?? "";
    const [minute, hour, ...rest] = schedule.split(" ");
    expect(minute).toMatch(/^([0-9]|[1-5][0-9])$/);
    expect(hour).toMatch(/^([0-9]|1[0-9]|2[0-3])$/);
    expect(rest).toEqual(["*", "*", "*"]);
  });
});
