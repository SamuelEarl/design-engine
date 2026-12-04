// The pseudo-classes whose argument is a forgiving selector list. They stand for their argument: they rank by it, and
// a browser that doesn't know a pseudo in it drops only that argument, not the rule.
export const forgivingPseudoClasses = new Set(["is", "where"]);

// Matches an @starting-style at-rule, up to the end of its name. The validator lets an alias be one, and the stylesheet
// writer sorts its rules after every other rule (ADR 0005, section 11).
export const startingStylePattern = /^\s*@starting-style(?![\w-])/i;

// The pseudo-class order list (ADR 0005, section 6), from first (loses a tie) to last (wins a tie). The browser compares
// specificity first, so this order only decides between rules with the same specificity for the same property.
// A functional pseudo-class is written with "()". A rule ranks by its highest-listed pseudo-class: :is() and :where()
// rank by their argument, :not() ranks first, and :has() keeps its own place whatever its argument. A rule with no
// listed pseudo-class ranks first. Pseudo-element rules are a group of their own, after the pseudo-class rules.
export const pseudoSelectors = [
  // 1. Structure
  ":root",
  ":scope",
  ":has()",
  ":first-child",
  ":last-child",
  ":only-child",
  ":first-of-type",
  ":last-of-type",
  ":only-of-type",
  ":nth-child()",
  ":nth-last-child()",
  ":nth-of-type()",
  ":nth-last-of-type()",
  // 2. Links and location
  ":link",
  ":any-link",
  ":local-link",
  ":target-within",
  ":target",
  ":visited",
  ":dir()",
  ":lang()",
  // 3. Form and validation. They come before the interaction states, so a hovered invalid field shows the hover style.
  ":enabled",
  ":optional",
  ":read-write",
  ":default",
  ":autofill",
  ":empty",
  ":focus-within",
  ":required",
  ":read-only",
  ":placeholder-shown",
  ":in-range",
  ":out-of-range",
  ":checked",
  ":indeterminate",
  ":blank",
  ":valid",
  ":invalid",
  ":user-valid",
  ":user-invalid",
  // 4. Element and media state
  ":defined",
  ":open",
  ":popover-open",
  ":modal",
  ":fullscreen",
  ":picture-in-picture",
  ":paused",
  ":playing",
  ":current",
  ":past",
  ":future",
  // 5. Interaction, from weakest to strongest
  ":hover",
  ":focus",
  ":focus-visible",
  ":active",
  // 6. Disabled. A disabled element still matches :hover, so it comes last.
  ":disabled",
] as const;
