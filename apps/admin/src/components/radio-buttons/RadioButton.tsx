import { omit } from "solid-js";
import type { ComponentProps, JSX } from "@solidjs/web";
import { css, elementStyles, theme, type StyleObject } from "@/css-engine";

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
const radioStyles = {
  appearance: "none",
  flexShrink: "0",
  width: theme.sizes[6],
  height: theme.sizes[6],
  margin: "0",
  border: theme.borders.tertiaryBorder,
  borderRadius: "50%",
  backgroundColor: colors.canvasBackgroundColor,
  outlineWidth: theme.sizes[0],
  outlineStyle: theme.outlines.outlineStyle,
  outlineColor: colors.primaryFillColor,
  outlineOffset: theme.outlines.outlineOffset,
  cursor: "pointer",
  // Shows the shadow when the pointer is anywhere over the label, not only over the circle.
  // `:where()` adds no specificity, so the `:disabled` rule below still wins.
  ":where(label:hover *)": {
    boxShadow: theme.boxShadows.surface,
  },
  ":focus-visible": {
    outlineWidth: theme.outlines.outlineWidth,
  },
  // The dot is a gradient in the current text color, so the `:disabled` text color also dims the dot.
  ":checked": {
    backgroundColor: colors.primaryFillColor,
    borderColor: colors.primaryFillColor,
    color: colors.primaryTextColor,
    backgroundImage: "radial-gradient(circle, currentcolor 0 30%, transparent 35%)",
  },
  ":disabled": {
    ...elementStyles.disabledStyles,
    boxShadow: "none",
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
      <input {...rest} type="radio" class={css(radioStyles)} />
      {props.label ?? props.value}
    </label>
  );
}
