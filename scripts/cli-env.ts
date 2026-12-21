import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import dotenv from "dotenv";

/**
 * Loads .env.local / .env ONLY when MONGODB_URI is not already set in the terminal.
 * Guarantees a terminal-provided MONGODB_URI is never overwritten.
 * Never prints the connection string.
 */
export function loadEnvKeepingTerminalMongoUri(): "terminal" | "dotenv" {
  if (process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0) {
    console.log("Using MONGODB_URI from your terminal environment (not overridden by .env).");
    return "terminal";
  }

  // override: false ensures no existing terminal variables are ever replaced.
  dotenv.config({ path: ".env.local", override: false });
  dotenv.config({ path: ".env", override: false });
  console.log("Loaded environment variables from .env.local / .env.");
  return "dotenv";
}

/**
 * Prints the target database name (never the URI) and asks for explicit confirmation.
 * Returns false if declined or if stdin is non-interactive.
 */
export async function confirmDatabaseAction(
  dbName: string,
  actionDescription: string,
): Promise<boolean> {
  console.log(`Target database name: ${dbName}`);
  console.log(`Action: ${actionDescription}`);

  if (!stdin.isTTY) {
    console.error(
      "Refusing to proceed without interactive confirmation (no TTY detected).",
    );
    return false;
  }

  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const answer = (
      await rl.question(
        `Type "${dbName}" (or "yes") to continue, or press Enter to cancel: `,
      )
    ).trim();
    return answer === dbName || answer.toLowerCase() === "yes";
  } finally {
    rl.close();
  }
}
