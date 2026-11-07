// The cascade order of the pseudo-states that compete with each other. A style object accepts any standard
// pseudo-class or pseudo-element, but generateAtomicCSS writes the rules for these keys last, in this order,
// and a later rule wins. Interaction states go from weakest to strongest (hover, focus,
// focus-visible, active), and disabled comes last because a disabled element still matches :hover.
export const pseudoSelectors = [
  ":hover",
  ":focus",
  ":focus-visible",
  ":active",
  ":disabled",
  "::placeholder",
] as const;
