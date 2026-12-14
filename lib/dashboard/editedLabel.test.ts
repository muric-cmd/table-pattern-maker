import { describe, expect, it } from "vitest";
import { editedLabel } from "./editedLabel";

const NOW = new Date("2026-12-14T12:00:00Z");
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function ago(ms: number): Date {
  return new Date(NOW.getTime() - ms);
}

describe("editedLabel", () => {
  it.each([
    [10 * SECOND, "Edited just now"],
    [MINUTE, "Edited 1 minute ago"],
    [59 * MINUTE, "Edited 59 minutes ago"],
    [HOUR, "Edited 1 hour ago"],
    [23 * HOUR, "Edited 23 hours ago"],
    [30 * HOUR, "Edited yesterday"],
    [3 * DAY, "Edited 3 days ago"],
    [6.9 * DAY, "Edited 6 days ago"],
    [7 * DAY, "Edited 7 Dec 2026"],
  ])("%d ms ago → %s", (ms, label) => {
    expect(editedLabel(ago(ms), NOW)).toBe(label);
  });

  it("treats a future timestamp (clock skew) as just now", () => {
    expect(editedLabel(new Date(NOW.getTime() + 5 * MINUTE), NOW)).toBe("Edited just now");
  });
});
