// A unified diff of two texts, in the format `diff -u` and `git diff` print, and diffCopies, which compares an app's
// copies with the master copy file by file. `dsngn diff` uses them for every target, so both kinds of diff print the
// same format: `dsngn diff templates` shows how an app's copies differ from the templates, and `dsngn diff components`
// shows how an app's components differ from the master copy.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// One of the app's copies and the master file it was copied from. appFile is relative to the app root and is the
// diff's "---" name; masterName is its "+++" name. masterText, when given, is what the copy started as, such as the
// master file with its imports rewritten for the app, and is compared in place of the file at masterPath.
export type Copy = { appFile: string; masterPath: string; masterName: string; masterText?: string };

// Returns one section for each copy that differs from its master file: a unified diff, or a "Missing:" line when the
// app doesn't have the file. Copies that match get no section. Compares with "\n" line endings, so a copy that Git
// checked out with CRLF endings doesn't differ on every line.
export function diffCopies(appRoot: string, copies: Copy[]): string[] {
  const sections: string[] = [];
  for (const { appFile, masterPath, masterName, masterText } of copies) {
    if (!existsSync(join(appRoot, appFile))) {
      sections.push(`Missing: ${appFile}\n`);
      continue;
    }
    const mine = readFileSync(join(appRoot, appFile), "utf-8").replaceAll("\r\n", "\n");
    const master = (masterText ?? readFileSync(masterPath, "utf-8")).replaceAll("\r\n", "\n");
    if (mine !== master) sections.push(unifiedDiff(mine, master, appFile, masterName));
  }
  return sections;
}

// A line of a text. noNewline marks a last line with no "\n" after it.
type TextLine = { text: string; noNewline: boolean };
type Line = TextLine & { kind: " " | "-" | "+"; oldLine: number; newLine: number };

// The number of unchanged lines shown around each change, the same as `diff -u` and `git diff`.
const contextLines = 3;

// Returns a unified diff from a to b. It finds the longest common subsequence of lines with a table, which is fast
// enough for template and component files of a few hundred lines.
export function unifiedDiff(a: string, b: string, aName: string, bName: string): string {
  const aLines = splitLines(a);
  const bLines = splitLines(b);
  // common[i][j] is the length of the longest common subsequence of aLines[i..] and bLines[j..].
  const common = Array.from({ length: aLines.length + 1 }, () => new Array<number>(bLines.length + 1).fill(0));
  for (let i = aLines.length - 1; i >= 0; i--) {
    for (let j = bLines.length - 1; j >= 0; j--) {
      common[i][j] = same(aLines[i], bLines[j]) ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }

  const lines: Line[] = [];
  let i = 0;
  let j = 0;
  while (i < aLines.length || j < bLines.length) {
    if (i < aLines.length && j < bLines.length && same(aLines[i], bLines[j])) {
      lines.push({ kind: " ", ...aLines[i], oldLine: i++, newLine: j++ });
    }
    else if (j >= bLines.length || (i < aLines.length && common[i + 1][j] >= common[i][j + 1])) {
      lines.push({ kind: "-", ...aLines[i], oldLine: i++, newLine: j });
    }
    else {
      lines.push({ kind: "+", ...bLines[j], oldLine: i, newLine: j++ });
    }
  }

  // Groups the changes into hunks, each with up to contextLines unchanged lines on either side. Two changes
  // closer than twice that share a hunk.
  const changed = lines.flatMap((line, index) => (line.kind === " " ? [] : [index]));
  const hunks: [number, number][] = [];
  for (const index of changed) {
    const start = Math.max(0, index - contextLines);
    const end = Math.min(lines.length, index + contextLines + 1);
    const last = hunks.at(-1);
    if (last && start <= last[1]) last[1] = end;
    else hunks.push([start, end]);
  }

  const output = [`--- ${aName}`, `+++ ${bName}`];
  for (const [start, end] of hunks) {
    const hunk = lines.slice(start, end);
    const oldCount = hunk.filter((line) => line.kind !== "+").length;
    const newCount = hunk.filter((line) => line.kind !== "-").length;
    // Unified diffs number lines from 1. An empty range, such as the old side of a line added to an empty text, is
    // numbered by the line before it, so it starts at 0 at the top of the text.
    const rangeStart = (line: number, count: number) => (count === 0 ? line : line + 1);
    output.push(`@@ -${rangeStart(hunk[0].oldLine, oldCount)},${oldCount} +${rangeStart(hunk[0].newLine, newCount)},${newCount} @@`);
    for (const line of hunk) {
      output.push(`${line.kind}${line.text}`);
      if (line.noNewline) output.push("\\ No newline at end of file");
    }
  }
  return `${output.join("\n")}\n`;
}

// Splits a text into lines the way `diff -u` reads a file: the "\n" at the end of a text ends its last line instead
// of starting an empty one, so an empty text has no lines.
function splitLines(text: string): TextLine[] {
  if (text === "") return [];
  const texts = text.split("\n");
  const endsWithNewline = texts.at(-1) === "";
  if (endsWithNewline) texts.pop();
  return texts.map((line, index) => ({ text: line, noNewline: !endsWithNewline && index === texts.length - 1 }));
}

// A last line with no "\n" after it differs from the same line with one, the same as in `diff -u`.
const same = (a: TextLine, b: TextLine) => a.text === b.text && a.noNewline === b.noNewline;
