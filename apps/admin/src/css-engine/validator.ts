// Checks resolved CSS against the CSS grammar with css-tree. It knows nothing about the theme,
// the builder, or the plugin. css-tree runs only in Node, so nothing in the browser imports this file.
import { lexer, parse } from "css-tree";

// `property` is the CSS name (kebab-case). `source` says where the declaration came from.
export type Declaration = { property: string; value: string; source: string };

export type SelectorInput = { selector: string; source: string };

// `reason` is css-tree's message. A declaration error has `property` and `value`, a selector error has `selector`.
export type ValidationError = {
  source: string;
  property?: string;
  value?: string;
  selector?: string;
  reason: string;
};

function checkDeclaration({ property, value, source }: Declaration): ValidationError | undefined {
  // Custom properties accept any value, and css-tree can't match a value that uses var().
  if (property.startsWith("--") || value.includes("var(")) return undefined;
  const { error } = lexer.matchProperty(property, value);
  return error ? { source, property, value, reason: error.message } : undefined;
}

function checkSelector({ selector, source }: SelectorInput): ValidationError | undefined {
  // css-tree throws on a broken selector list, so the error comes from the catch block.
  try {
    parse(selector, { context: "selectorList" });
  }
  catch (error) {
    return { source, selector, reason: error instanceof Error ? error.message : String(error) };
  }
  return undefined;
}

// Returns every error, declarations first, each group in input order.
export function validate(input: { declarations: Declaration[]; selectors: SelectorInput[] }): ValidationError[] {
  return [
    ...input.declarations.map(checkDeclaration),
    ...input.selectors.map(checkSelector),
  ].filter((error): error is ValidationError => error !== undefined);
}
