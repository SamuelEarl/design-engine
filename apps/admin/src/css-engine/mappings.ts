// Maps "_"-prefixed theme keys to their CSS pseudo-class selectors.
// The keys stay literal so the style type can list the known pseudo-states.
// The order is the cascade order: generateAtomicCSS writes pseudo-state rules in this order,
// and a later rule wins. Interaction states go from weakest to strongest (hover, focus,
// focusVisible, active), and disabled comes last because a disabled element still matches :hover.
export const pseudoSelectors = {
  _hover: ":hover",
  _focus: ":focus",
  _focusVisible: ":focus-visible",
  _active: ":active",
  _disabled: ":disabled",
  _placeholder: "::placeholder",
} satisfies Record<`_${string}`, string>;
