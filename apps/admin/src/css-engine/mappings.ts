// Maps "_"-prefixed theme keys to their CSS pseudo-class selectors.
export const pseudoSelectors: Record<string, string> = {
  _hover: ":hover",
  _focus: ":focus",
  _focusVisible: ":focus-visible",
  _active: ":active",
  _disabled: ":disabled",
  _placeholder: "::placeholder",
};
