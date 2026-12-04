#!/usr/bin/env node
// The `fanny-pack` command. The published package runs the compiled dist/fanny-pack/cli.js. In the workspace,
// bin/fanny-pack.js runs this file through tsx, so it needs no build.
import { runCli } from "./fanny-pack.js";

const { exitCode, output, errors } = await runCli(process.argv.slice(2), process.cwd());
process.stdout.write(output);
process.stderr.write(errors);
process.exitCode = exitCode;
