#!/usr/bin/env node
// The `dsngn` command. The published package runs the compiled dist/cli.js. In the workspace, bin/dsngn.js runs this
// file through tsx, so it needs no build.
import { createInterface } from "node:readline/promises";
import type { Interface } from "node:readline/promises";
import { runCli } from "./dsngn.ts";
import type { Ask } from "./dsngn.ts";

// `dsngn init` asks its questions only in a terminal. The prompt opens on the first question, so the other commands
// never hold stdin open. Ctrl+C or Ctrl+D while it asks exits with the usual 130 and writes nothing. Without the
// close handler, Ctrl+D would leave the question unanswered and Node would exit with 13 on the unsettled await.
let prompt: Interface | undefined;
let asking = false;
const quit = () => {
  process.stdout.write("\n");
  process.exit(130);
};
const ask: Ask | undefined = process.stdin.isTTY
  ? async (question) => {
    if (prompt === undefined) {
      prompt = createInterface({ input: process.stdin, output: process.stdout });
      prompt.on("SIGINT", quit);
      prompt.on("close", () => {
        if (asking) quit();
      });
    }
    asking = true;
    try {
      return await prompt.question(question);
    }
    finally {
      asking = false;
    }
  }
  : undefined;

try {
  const { exitCode, output, errors } = await runCli(process.argv.slice(2), process.cwd(), ask);
  process.stdout.write(output);
  process.stderr.write(errors);
  process.exitCode = exitCode;
}
finally {
  prompt?.close();
}
