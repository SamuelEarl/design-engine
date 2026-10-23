// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildShorthandTable, serializeShorthandTable } from "./shorthands";
import { shorthands } from "./shorthands.generated";

const table = buildShorthandTable();

describe("buildShorthandTable", () => {
  it("maps a shorthand to the longhands mdn-data lists, in camelCase", () => {
    expect(table.margin).toEqual(expect.arrayContaining(["marginTop", "marginRight", "marginBottom", "marginLeft"]));
    expect(table.background).toContain("backgroundColor");
  });

  it("expands entries that are shorthands themselves", () => {
    // mdn-data lists border-color under border, and border-top-color under border-color.
    expect(table.border).toEqual(expect.arrayContaining(["borderColor", "borderTopColor", "borderBottomWidth"]));
    // mdn-data lists background-position under background, and background-position-x under background-position.
    expect(table.background).toEqual(expect.arrayContaining(["backgroundPosition", "backgroundPositionX"]));
  });

  it("includes the logical longhands", () => {
    expect(table.margin).toEqual(expect.arrayContaining([
      "marginBlock", "marginBlockStart", "marginBlockEnd", "marginInline", "marginInlineStart", "marginInlineEnd",
    ]));
    expect(table.padding).toEqual(expect.arrayContaining(["paddingBlock", "paddingBlockEnd", "paddingInlineStart"]));
    expect(table.inset).toEqual(expect.arrayContaining(["insetBlock", "insetInlineEnd"]));
    expect(table.borderColor).toEqual(expect.arrayContaining(["borderBlockColor", "borderInlineStartColor"]));
    expect(table.border).toEqual(expect.arrayContaining(["borderBlockStart", "borderInlineEndWidth", "borderTop"]));
    expect(table.borderRadius).toEqual(expect.arrayContaining(["borderStartStartRadius", "borderEndEndRadius"]));
    expect(table.scrollMargin).toEqual(expect.arrayContaining(["scrollMarginBlock", "scrollMarginInlineStart"]));
    expect(table.scrollPadding).toEqual(expect.arrayContaining(["scrollPaddingInline", "scrollPaddingBlockEnd"]));
    expect(table.overscrollBehavior).toEqual(expect.arrayContaining(["overscrollBehaviorBlock", "overscrollBehaviorInline"]));
    expect(table.containIntrinsicSize).toEqual(expect.arrayContaining(["containIntrinsicBlockSize", "containIntrinsicInlineSize"]));
  });

  it("includes the reset-only longhands", () => {
    expect(table.border).toEqual(expect.arrayContaining(["borderImage", "borderImageSource", "borderImageWidth"]));
    expect(table.font).toEqual(expect.arrayContaining(["fontKerning", "fontSizeAdjust", "fontVariationSettings"]));
  });

  // mdn-data lists these with "asSpecified" instead of their longhands.
  it("includes the shorthands that mdn-data doesn't expand", () => {
    expect(table.fontVariant).toEqual(expect.arrayContaining(["fontVariantCaps", "fontVariantNumeric", "fontVariantEmoji"]));
    expect(table.font).toEqual(expect.arrayContaining(["fontVariant", "fontVariantCaps", "fontVariantLigatures"]));
    expect(table.fontSynthesis).toEqual(expect.arrayContaining(["fontSynthesisWeight", "fontSynthesisPosition"]));
    expect(table.whiteSpace).toEqual(["whiteSpaceCollapse", "textWrapMode"]);
  });

  it("fixes mdn-data's entries for the logical border sides", () => {
    // mdn-data lists border-width under border-inline-start and border-top-width under border-block-end.
    expect(table.borderInlineStart).toEqual(["borderInlineStartWidth", "borderInlineStartStyle", "borderInlineStartColor"]);
    expect(table.borderBlockEnd).toEqual(["borderBlockEndWidth", "borderBlockEndStyle", "borderBlockEndColor"]);
  });

  it("leaves out vendor-prefixed properties", () => {
    const names = Object.entries(table).flatMap(([shorthand, longhands]) => [shorthand, ...longhands]);
    expect(names.filter(name => /^[A-Z]/.test(name))).toEqual([]);
  });

  it("lists each longhand once", () => {
    for (const longhands of Object.values(table)) {
      expect(new Set(longhands).size).toBe(longhands.length);
    }
  });
});

describe("shorthands.generated.ts", () => {
  // The plugin rewrites the file on every build. A stale copy means the plugin didn't run after a change.
  it("matches the table built from mdn-data", () => {
    expect(shorthands).toEqual(table);
  });

  it("round-trips through serializeShorthandTable", () => {
    expect(serializeShorthandTable(table)).toContain(`"margin": ${JSON.stringify(table.margin)},`);
  });
});
