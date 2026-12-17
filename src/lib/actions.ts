import { toast } from "sonner";

const UNDO_MS = 20_000;

/** Run a service call and report the outcome. Resolves to true on success. With `undo`, the message offers an Undo button. */
export async function runAction<T>(
  action: () => Promise<T>,
  success: string,
  description?: string,
  undo?: { run: (result: T) => Promise<unknown>; success: string },
): Promise<boolean> {
  try {
    const result = await action();
    toast.success(success, {
      description,
      ...(undo && {
        duration: UNDO_MS,
        action: {
          label: "Undo",
          onClick: () => void runAction(() => undo.run(result), undo.success, description),
        },
      }),
    });
    return true;
  } catch (error) {
    toast.error("Could not complete that action", {
      description: error instanceof Error ? error.message : "Unknown error",
      action: { label: "Retry", onClick: () => void runAction(action, success, description, undo) },
    });
    return false;
  }
}
