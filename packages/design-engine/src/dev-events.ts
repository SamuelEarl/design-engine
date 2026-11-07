// The custom event css() sends to the dev server before it throws on a class with no rule. Vite doesn't show
// runtime errors in its error overlay, so vite-plugin.ts listens for this event and sends the error back to that
// browser as an overlay error. Both sides import it from here, so the name and the data can't drift apart.
export const missingClassEvent = "design-engine:missing-class";

export type MissingClassData = {
  // The error message css() throws.
  message: string;
  // The thrown error's stack, so the overlay shows where the css() call is.
  stack: string;
};
