import { omit } from "solid-js";
import type { ComponentProps, JSX } from "@solidjs/web";
import { css, elementStyles, theme, type StyleObject } from "@/design-engine";

const { colors } = theme;

const labelStyles = {
  display: "inline-flex",
  alignItems: "center",
  gap: theme.sizes[2],
  color: colors.textColor,
  cursor: "pointer",
  userSelect: "none",
} satisfies StyleObject;

const disabledLabelStyles = {
  color: colors.disabledTextColor,
  cursor: "default",
} satisfies StyleObject;

// The input itself draws the circle. `appearance: none` removes the browser's radio, so the input keeps its
// keyboard focus and screen reader behavior, and `:checked`, `:disabled`, and `:focus-visible` style it directly.
// elementStyles.checkableStyles sets the background, border, outline, hover, focus, and disabled styles.
const radioStyles = {
  appearance: "none",
  // Centers the dot in the circle.
  display: "grid",
  placeContent: "center",
  flexShrink: "0",
  width: theme.sizes[6],
  height: theme.sizes[6],
  margin: "0",
  // Overrides the field border radius in checkableStyles.
  borderRadius: "50%",
  cursor: "pointer",
  // The dot. The inset shadow fills it with the current text color, so the `:disabled` text color also dims it.
  // Forced colors mode (Windows high contrast) removes shadows, so the background color shows instead,
  // in the system text color.
  "&::before": {
    content: "\"\"",
    width: theme.sizes[2.5],
    height: theme.sizes[2.5],
    borderRadius: "50%",
    boxShadow: `inset ${theme.sizes[4]} ${theme.sizes[4]} currentcolor`,
    backgroundColor: "CanvasText",
    transform: "scale(0)",
    transition: theme.transitions.transform,
    // Reduced-motion users get the mark at once, without the scale animation.
    "@reducedMotion": { transition: "none" },
  },
  "&:checked": {
    backgroundColor: colors.primaryFillColor,
    borderColor: colors.primaryFillColor,
    color: colors.primaryTextColor,
  },
  "&:checked::before": {
    transform: "scale(1)",
  },
} satisfies StyleObject;

// "type" is omitted because this component is always a radio button.
// "class" and "style" are omitted because the component manages its own classes via css().
type RadioButtonProps = Omit<ComponentProps<"input">, "type" | "class" | "style" | "children"> & {
  // The text next to the circle. It defaults to `value`.
  label?: JSX.Element;
  // Styles for the <label> that wraps the circle and the text, such as a margin.
  cssOverrides?: StyleObject;
};

export function RadioButton(props: RadioButtonProps) {
  const rest = omit(props, "label", "cssOverrides");

  return (
    // The <label> wraps the input, so a click on the text selects the radio button without an `id` and `for` pair.
    <label
      class={css(
        labelStyles,
        // Solid types `disabled` as `boolean | ""`, and css() doesn't accept "".
        !!props.disabled && disabledLabelStyles,
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
    >
      <input {...rest} type="radio" class={css(elementStyles.checkableStyles, radioStyles)} />
      {props.label ?? props.value}
    </label>
  );
}
