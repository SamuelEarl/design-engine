#!/usr/bin/env node
// The workspace's `fanny-pack` command. The CLI is TypeScript source in the workspace, so this runs
// src/fanny-pack/cli.ts through tsx. The published package doesn't include bin/: its publishConfig.bin runs
// dist/fanny-pack/cli.js.
import { register } from "tsx/esm/api";

register();
await import("../src/fanny-pack/cli.ts");
