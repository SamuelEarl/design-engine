// A unified diff of two texts, in the format `diff -u` and `git diff` print. `fanny-pack diff` uses it to show how
// an app's copies differ from the master copy. It's a copy of packages/design-engine/src/unified-diff.ts, so the CLI
// doesn't depend on the Design Engine.

type Line = { kind: " " | "-" | "+"; text: string; oldLine: number; newLine: number };

// The number of unchanged lines shown around each change, the same as `diff -u` and `git diff`.
const contextLines = 3;

// Returns a unified diff from a to b. It finds the longest common subsequence of lines with a table, which is fast
// enough for template files of a few hundred lines.
export function unifiedDiff(a: string, b: string, aName: string, bName: string): string {
  const aLines = a.split("\n");
  const bLines = b.split("\n");
  // common[i][j] is the length of the longest common subsequence of aLines[i..] and bLines[j..].
  const common = Array.from({ length: aLines.length + 1 }, () => new Array<number>(bLines.length + 1).fill(0));
  for (let i = aLines.length - 1; i >= 0; i--) {
    for (let j = bLines.length - 1; j >= 0; j--) {
      common[i][j] = aLines[i] === bLines[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }

  const lines: Line[] = [];
  let i = 0;
  let j = 0;
  while (i < aLines.length || j < bLines.length) {
    if (i < aLines.length && j < bLines.length && aLines[i] === bLines[j]) {
      lines.push({ kind: " ", text: aLines[i], oldLine: i++, newLine: j++ });
    }
    else if (j >= bLines.length || (i < aLines.length && common[i + 1][j] >= common[i][j + 1])) {
      lines.push({ kind: "-", text: aLines[i], oldLine: i++, newLine: j });
    }
    else {
      lines.push({ kind: "+", text: bLines[j], oldLine: i, newLine: j++ });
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
    // Unified diffs number lines from 1. split() gives every text at least one line, so a hunk always holds a line
    // of each text and never has an empty range.
    output.push(`@@ -${hunk[0].oldLine + 1},${oldCount} +${hunk[0].newLine + 1},${newCount} @@`);
    for (const line of hunk) output.push(`${line.kind}${line.text}`);
  }
  return `${output.join("\n")}\n`;
}
