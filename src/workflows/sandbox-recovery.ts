import { sleep } from "workflow";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { sandboxRecoveryTick, stopSandboxRecovery } from "../server/sandbox-recovery-step";

// The short test also exercises a handoff, then stops automatically.
export async function sandboxRecovery(generation: string, test: boolean, sequence = 0): Promise<void> {
  "use workflow";
  const cycles = test ? 2 : 96;
  for (let i = 0; i < cycles; i++) {
    const result = await sandboxRecoveryTick(generation, sequence);
    if (result === "stopped") return;
    if (test && i === cycles - 1) break;
    // Bound usage on Hobby even during errors or a sustained backlog.
    await sleep(test ? "10s" : "15m");
  }
  if (test && sequence > 0) await stopSandboxRecovery(generation);
  else {
    try {
      await start(sandboxRecovery, [generation, test, sequence + 1], {
        deploymentId: "latest",
        hook: { token: `hpos-sandbox-${generation}-${sequence + 1}`, minRetention: "1 day" },
      });
    } catch (error) {
      // A retry may discover that the continuation was already accepted.
      if (!HookConflictError.is(error)) throw error;
    }
  }
}
