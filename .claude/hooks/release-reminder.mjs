// Claude Code PostToolUse hook: after a Bash command closes a GitHub issue (`gh issue close`, as /qa does),
// remind the user to add a changeset and how to release. See CONTRIBUTING.md#release-checklist.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const input = JSON.parse(readFileSync(0, "utf-8"));
const command = input.tool_input?.command ?? "";
// Match `gh issue close` only where it runs: at the start of a line or after `;`, `&`, `&&`, `|` or `||`.
// A command that only mentions it, in quotes or in text written to a file, doesn't count.
if (!/(?:^|[;&|])\s*gh\s+issue\s+close\b/m.test(command)) process.exit(0);

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
let pending = 0;
try {
  pending = readdirSync(join(projectDir, ".changeset")).filter((name) => name.endsWith(".md") && name !== "README.md").length;
} catch {
  // No .changeset folder on this checkout: report none.
}

const reminder = [
  "Release reminder (CONTRIBUTING.md → Release checklist):",
  "- Did this issue change what npm users get (src/, templates/, components/, registry.json, or package.json exports, bin, files or dependencies)? Then it needs a changeset: `pnpm changeset`, committed with the work.",
  `- Changesets waiting on this checkout: ${pending}.`,
  "- To release: merge dev into main (`git merge --ff-only dev`) and push, merge the Version Packages PR (changeset-release/main), then merge main back into dev.",
].join("\n");

process.stdout.write(
  JSON.stringify({
    systemMessage: reminder,
    hookSpecificOutput: {
      hookEventName: "PostToolUse",
      additionalContext: `An issue was just closed. Pass this release reminder on to the user in your reply:\n${reminder}`,
    },
  }),
);
