import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AutosaveStatus } from "@/lib/hooks/useAutosave";
import { SaveIndicator } from "./SaveIndicator";

afterEach(() => {
  cleanup();
});

describe("SaveIndicator", () => {
  it.each<[AutosaveStatus, string]>([
    ["saved", "Saved"],
    ["pending", "Saving…"],
    ["saving", "Saving…"],
    ["error", "Not saved"],
  ])("%s shows %s inside a status region", (status, text) => {
    render(<SaveIndicator status={status} onRetry={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent(text);
  });

  it.each<AutosaveStatus>(["saved", "pending", "saving"])("%s shows no Retry button", (status) => {
    render(<SaveIndicator status={status} onRetry={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("error shows a Retry button with an icon that calls onRetry", () => {
    const onRetry = vi.fn();
    render(<SaveIndicator status="error" onRetry={onRetry} />);
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry.querySelector("svg")).not.toBeNull();
    fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
