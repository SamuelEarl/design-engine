#!/usr/bin/env node
// The workspace's `fanny-pack` command. The CLI is TypeScript source in the workspace, so this runs cli/src/cli.ts
// through tsx. The published package doesn't include bin/: its publishConfig.bin runs cli/dist/cli.js.
import { register } from "tsx/esm/api";

register();
await import("../cli/src/cli.ts");
