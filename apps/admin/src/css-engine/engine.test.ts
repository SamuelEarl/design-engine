import { describe, expect, it } from "vitest";
import { generateAtomicCSS, generateGlobalCSS } from "./engine";
import { theme } from "./theme";

const { sizes } = theme;

describe("block and inline properties", () => {
  it("pass through unchanged in atomic rules", () => {
    const css = generateAtomicCSS([
      { paddingBlock: sizes[2], paddingInline: sizes[6], marginBlock: sizes[4], marginInline: sizes[0] },
    ]);

    expect(css).toContain(".paddingBlock_size-2{padding-block:0.5rem}");
    expect(css).toContain(".paddingInline_size-6{padding-inline:1.5rem}");
    expect(css).toContain(".marginBlock_size-4{margin-block:1rem}");
    expect(css).toContain(".marginInline_size-0{margin-inline:0rem}");
  });

  it("pass through unchanged in global rules", () => {
    const css = generateGlobalCSS({ td: { paddingBlock: sizes[2], paddingInline: sizes[6] } });

    expect(css).toBe("td{padding-block:0.5rem;padding-inline:1.5rem}");
  });
});

describe("nested value objects", () => {
  it("throw in atomic rules and name the property", () => {
    expect(() => generateAtomicCSS([{ padding: { v: sizes[2], h: sizes[6] } }])).toThrow(/padding/);
  });

  it("throw in global rules and name the property", () => {
    expect(() => generateGlobalCSS({ hr: { margin: { v: sizes[8], h: sizes[0] } } })).toThrow(/margin/);
  });

  it("throw for array values too", () => {
    expect(() => generateAtomicCSS([{ padding: [sizes[2], sizes[6]] }])).toThrow(/"padding" has an object or array value/);
  });
});
