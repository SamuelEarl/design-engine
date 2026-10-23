// The pseudo-state keys a style object accepts. Each key is the CSS pseudo-class or pseudo-element itself.
// The entries stay literal so the style type can list the known pseudo-states.
// The order is the cascade order: generateAtomicCSS writes pseudo-state rules in this order,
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
