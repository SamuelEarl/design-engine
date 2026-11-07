// The fixture app has no JSX framework, so its JSX elements take any attributes.
declare namespace JSX {
  type Element = unknown;
  interface IntrinsicElements {
    [element: string]: Record<string, unknown>;
  }
}
