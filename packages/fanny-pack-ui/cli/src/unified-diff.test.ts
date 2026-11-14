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
    const a = ["one", "two"].join("\n");
    const b = ["one", "two", "three"].join("\n");

    expect(unifiedDiff(a, b, "a", "b")).toBe("--- a\n+++ b\n@@ -1,2 +1,3 @@\n one\n two\n+three\n");
  });

  it("treats an empty text as one empty line and numbers a removed last line", () => {
    expect(unifiedDiff("", "new", "a", "b")).toBe("--- a\n+++ b\n@@ -1,1 +1,1 @@\n-\n+new\n");
    expect(unifiedDiff("one\ntwo", "one", "a", "b")).toBe("--- a\n+++ b\n@@ -1,2 +1,1 @@\n one\n-two\n");
  });
});
