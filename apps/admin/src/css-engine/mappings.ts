// Maps theme shorthand keys to their real CSS property names.
// Shorthand keys like "bg" and "bd-width" are not valid CSS properties on their own.
export const propertyAliases: Record<string, string> = {
  bg: "background-color",
  fg: "color",
  "bd-width": "border-width",
  "bd-style": "border-style",
  "bd-color": "border-color",
  "ol-width": "outline-width",
  "ol-style": "outline-style",
  "ol-color": "outline-color",
};

// Maps shorthand keys that have no single CSS equivalent to the multiple CSS properties they expand into.
// Example: "padding-x" is not a CSS property — it maps to padding-left and padding-right.
export const propertyExpansions: Record<string, string[]> = {
  "padding-x": ["padding-left", "padding-right"],
  "padding-y": ["padding-top", "padding-bottom"],
  "margin-x": ["margin-left", "margin-right"],
  "margin-y": ["margin-top", "margin-bottom"],
};

// Maps "_"-prefixed theme keys to their CSS pseudo-class selectors.
export const pseudoSelectors: Record<string, string> = {
  _hover: ":hover",
  _focus: ":focus",
  _focusVisible: ":focus-visible",
  _active: ":active",
  _disabled: ":disabled",
  _placeholder: "::placeholder",
};
