import { createRequire } from "node:module";
import { toCSSProperty } from "./engine.ts";
import type { ShorthandTable } from "./engine.ts";

// Node only. The browser gets the entries it needs from the plugin's virtual module, which the Vite plugin
// builds from this module, so mdn-data never reaches the browser bundle.
const require = createRequire(import.meta.url);
const properties: Record<string, { computed: unknown }> = require("mdn-data/css/properties.json");

// mdn-data gets these wrong. It lists border-width and border-style under the logical side shorthands, which
// would make borderInlineStart cover borderTopWidth, and it lists the border-top longhands under border-block-end.
const corrections: Record<string, string[]> = Object.fromEntries(
  ["border-block-start", "border-block-end", "border-inline-start", "border-inline-end"].map(side => [
    side,
    [`${side}-width`, `${side}-style`, `${side}-color`],
  ]),
);

// Longhands that mdn-data leaves out. The logical properties set the same boxes as the physical ones, so a
// shorthand that covers the physical sides also covers the logical ones. border also resets border-image,
// although it can't set it, and font resets font-kerning and the other properties listed under it here.
// mdn-data has no entries for border-block-width and the like, so they're added here as shorthands of their
// start and end longhands. It lists font-variant, font-synthesis, and white-space without their longhands, so
// they're added here too. Expansion fills in the rest, such as margin-block-start, and font picks up the
// font-variant longhands through font-variant.
const additions: Record<string, string[]> = {
  "margin": ["margin-block", "margin-inline"],
  "padding": ["padding-block", "padding-inline"],
  "inset": ["inset-block", "inset-inline"],
  "scroll-margin": ["scroll-margin-block", "scroll-margin-inline"],
  "scroll-padding": ["scroll-padding-block", "scroll-padding-inline"],
  "overscroll-behavior": ["overscroll-behavior-block", "overscroll-behavior-inline"],
  "contain-intrinsic-size": ["contain-intrinsic-block-size", "contain-intrinsic-inline-size"],
  "font": [
    "font-feature-settings", "font-kerning", "font-language-override", "font-optical-sizing", "font-size-adjust",
    "font-variation-settings",
  ],
  "font-variant": [
    "font-variant-alternates", "font-variant-caps", "font-variant-east-asian", "font-variant-emoji",
    "font-variant-ligatures", "font-variant-numeric", "font-variant-position",
  ],
  "font-synthesis": [
    "font-synthesis-weight", "font-synthesis-style", "font-synthesis-small-caps", "font-synthesis-position",
  ],
  "white-space": ["white-space-collapse", "text-wrap-mode"],
  "border": [
    "border-top", "border-right", "border-bottom", "border-left",
    "border-block", "border-inline", "border-image",
  ],
  "border-block": ["border-block-start", "border-block-end"],
  "border-inline": ["border-inline-start", "border-inline-end"],
  "border-radius": [
    "border-start-start-radius", "border-start-end-radius", "border-end-start-radius", "border-end-end-radius",
  ],
  ...Object.fromEntries(["width", "style", "color"].flatMap(part => [
    [`border-${part}`, [`border-block-${part}`, `border-inline-${part}`]],
    [`border-block-${part}`, [`border-block-start-${part}`, `border-block-end-${part}`]],
    [`border-inline-${part}`, [`border-inline-start-${part}`, `border-inline-end-${part}`]],
  ])),
};

// "border-top-color" → "borderTopColor", the key a style object uses.
function toCamelCase(property: string): string {
  return property.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

// Each shorthand's own longhands, before expansion. A shorthand's entry in mdn-data is an array of longhands.
// Every other property has a string there instead. Vendor-prefixed properties aren't valid style keys, so
// they're skipped.
function directLonghands(): Map<string, string[]> {
  const direct = new Map<string, string[]>();
  for (const [property, { computed }] of Object.entries(properties)) {
    if (property.startsWith("-") || !Array.isArray(computed)) continue;
    direct.set(property, corrections[property] ?? (computed as string[]));
  }
  for (const [property, longhands] of Object.entries(additions)) {
    direct.set(property, [...new Set([...(direct.get(property) ?? []), ...longhands])]);
  }
  return direct;
}

// Maps each shorthand to every longhand it covers, fully expanded, in camelCase. A covered shorthand is listed
// along with its own longhands, so border covers borderColor and borderTopColor.
export function buildShorthandTable(): Record<string, string[]> {
  const direct = directLonghands();
  const expanded = new Map<string, string[]>();

  function expand(property: string, visiting: Set<string>): string[] {
    const done = expanded.get(property);
    if (done) return done;
    // A cycle would mean bad data. Stopping keeps the build from overflowing the stack.
    if (visiting.has(property)) return [];
    visiting.add(property);
    const covered = new Set<string>();
    for (const longhand of direct.get(property) ?? []) {
      covered.add(longhand);
      for (const nested of direct.has(longhand) ? expand(longhand, visiting) : []) covered.add(nested);
    }
    visiting.delete(property);
    const result = [...covered];
    expanded.set(property, result);
    return result;
  }

  return Object.fromEntries(
    [...direct.keys()].map(property => [toCamelCase(property), expand(property, new Set()).map(toCamelCase)]),
  );
}

// Keeps the entries whose shorthand is in `properties`, which holds CSS property names such as "border-radius".
// The browser only needs the shorthands that its style objects use, so the table it gets grows with use.
export function pickShorthands(table: ShorthandTable, properties: Iterable<string>): ShorthandTable {
  const used = new Set(properties);
  return Object.fromEntries(Object.entries(table).filter(([shorthand]) => used.has(toCSSProperty(shorthand))));
}
