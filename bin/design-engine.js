#!/usr/bin/env node
// The workspace's `design-engine` command. The package's code is TypeScript source in the workspace, so this runs
// src/cli.ts through tsx. The published package doesn't include bin/: its publishConfig.bin runs dist/cli.js.
import { register } from "tsx/esm/api";

register();
await import("../src/cli.ts");
