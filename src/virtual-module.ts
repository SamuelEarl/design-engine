// The module the design-engine Vite plugin serves to css(). It changes with every build of generated.css.
declare module "virtual:design-engine" {
  // Every atomic class in generated.css. css() checks its classes against this list in dev.
  export const classNames: string[];
  // The shorthand table entries for the shorthands that appear in a rule in generated.css.
  export const shorthands: import("./engine.js").ShorthandTable;
}
