// The CSS variable that holds a color token, such as "--colors-textColor". The builder declares it on :root.
export function colorVariableName(token: string): string {
  return `--colors-${token}`;
}

export type ColorVariables<Tokens> = { [Token in keyof Tokens & string]: `var(--colors-${Token})` };

// Maps each color token to its CSS variable, so styles read `var(--colors-textColor)` instead of the raw color,
// and a mode only has to change the variable.
export function colorVariables<Tokens extends Record<string, string>>(tokens: Tokens): ColorVariables<Tokens> {
  return Object.fromEntries(
    Object.keys(tokens).map(token => [token, `var(${colorVariableName(token)})`]),
  ) as ColorVariables<Tokens>;
}

// Set inset to true to draw that layer inside the element's border instead of outside it.
type ShadowLayer = { inset?: boolean; hOffset: number; vOffset: number; blur: number; spread: number; color: string };

export function serializeBoxShadow(layers: ShadowLayer[]): string {
  return layers
    .map(l => `${l.inset ? "inset " : ""}${l.hOffset}px ${l.vOffset}px ${l.blur}px ${l.spread}px ${l.color}`)
    .join(", ");
}
