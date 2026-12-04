#!/usr/bin/env node
// The `dsngn` command. The published package runs the compiled dist/cli.js. In the workspace, bin/dsngn.js runs this
// file through tsx, so it needs no build.
import { runCli } from "./dsngn.js";

const { exitCode, output, errors } = await runCli(process.argv.slice(2), process.cwd());
process.stdout.write(output);
process.stderr.write(errors);
process.exitCode = exitCode;
