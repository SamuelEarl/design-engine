// Maps "_"-prefixed theme keys to their CSS pseudo-class selectors.
// The keys stay literal so the style type can list the known pseudo-states.
export const pseudoSelectors = {
  _hover: ":hover",
  _focus: ":focus",
  _focusVisible: ":focus-visible",
  _active: ":active",
  _disabled: ":disabled",
  _placeholder: "::placeholder",
} satisfies Record<`_${string}`, string>;
