#!/usr/bin/env node
// The `design-engine` command. The published package runs the compiled dist/cli.js. In the workspace,
// bin/design-engine.js runs this file through tsx, so it needs no build.
import { runCli } from "./init.js";

const { exitCode, output } = await runCli(process.argv.slice(2), process.cwd());
(exitCode === 0 ? process.stdout : process.stderr).write(output);
process.exitCode = exitCode;
