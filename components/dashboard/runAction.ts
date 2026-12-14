import { unstable_rethrow } from "next/navigation";
import type { ActionResult } from "@/app/patterns/actions";

type ServerAction = (prev: ActionResult, formData: FormData) => Promise<ActionResult>;

// Calls a Server Action and turns a network or server crash into a normal error result.
// Router errors (the redirect after a create) are rethrown so Next can navigate.
export async function runAction(
  action: ServerAction,
  prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    return await action(prev, formData);
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: "dashboard.error.generic" };
  }
}

export const INITIAL_RESULT: ActionResult = { ok: true };
