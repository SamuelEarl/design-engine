// @vitest-environment node
import { describe, expect, it } from "vitest";
import { unifiedDiff } from "./unified-diff.js";

const lines = (count: number) => Array.from({ length: count }, (_, index) => `line ${index + 1}`);

describe("unifiedDiff", () => {
  it("shows a changed line with three lines of context", () => {
    const a = lines(10);
    const b = [...a];
    b[4] = "changed";

    expect(unifiedDiff(a.join("\n"), b.join("\n"), "a.ts", "b.ts")).toBe([
      "--- a.ts",
      "+++ b.ts",
      "@@ -2,7 +2,7 @@",
      " line 2",
      " line 3",
      " line 4",
      "-line 5",
      "+changed",
      " line 6",
      " line 7",
      " line 8",
      "",
    ].join("\n"));
  });

  it("puts changes far apart in separate hunks and close ones in one", () => {
    const a = lines(30);
    const far = [...a];
    far[1] = "x";
    far[25] = "y";
    const close = [...a];
    close[1] = "x";
    close[6] = "y";

    expect(unifiedDiff(a.join("\n"), far.join("\n"), "a", "b").match(/^@@/gm)).toHaveLength(2);
    expect(unifiedDiff(a.join("\n"), close.join("\n"), "a", "b").match(/^@@/gm)).toHaveLength(1);
  });

  it("numbers an added line after the line before it", () => {
    const a = "one\ntwo\n";
    const b = "one\ntwo\nthree\n";

    expect(unifiedDiff(a, b, "a", "b")).toBe("--- a\n+++ b\n@@ -1,2 +1,3 @@\n one\n two\n+three\n");
  });

  it("numbers a removed last line", () => {
    expect(unifiedDiff("one\ntwo\n", "one\n", "a", "b")).toBe("--- a\n+++ b\n@@ -1,2 +1,1 @@\n one\n-two\n");
  });

  it("doesn't show the end of a text that ends with a newline as an empty line", () => {
    const a = `${lines(5).join("\n")}\n`;
    const b = `${lines(5).join("\n")}\nline 6\n`;

    expect(unifiedDiff(a, b, "a", "b")).toBe("--- a\n+++ b\n@@ -3,3 +3,4 @@\n line 3\n line 4\n line 5\n+line 6\n");
  });

  it("numbers an empty text's side from 0, as diff -u does", () => {
    expect(unifiedDiff("", "new\n", "a", "b")).toBe("--- a\n+++ b\n@@ -0,0 +1,1 @@\n+new\n");
    expect(unifiedDiff("old\n", "", "a", "b")).toBe("--- a\n+++ b\n@@ -1,1 +0,0 @@\n-old\n");
  });

  it("marks a last line with no newline, and shows a newline added at the end as a change", () => {
    expect(unifiedDiff("one\ntwo", "one\ntwo\n", "a", "b")).toBe(
      "--- a\n+++ b\n@@ -1,2 +1,2 @@\n one\n-two\n\\ No newline at end of file\n+two\n",
    );
  });
});
