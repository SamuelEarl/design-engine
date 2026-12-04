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

// The input itself draws the box. `appearance: none` removes the browser's checkbox, so the input keeps its
// keyboard focus and screen reader behavior, and `:checked`, `:indeterminate`, `:disabled`, and `:focus-visible`
// style it directly. The checkmark and the dash are its `::before`.
// elementStyles.checkableStyles sets the background, border, outline, hover, focus, and disabled styles.
const checkboxStyles = {
  appearance: "none",
  display: "grid",
  placeContent: "center",
  flexShrink: "0",
  width: theme.sizes[6],
  height: theme.sizes[6],
  margin: "0",
  // The mark draws in `currentcolor`, so the `:disabled` text color also dims the mark.
  color: colors.primaryTextColor,
  cursor: "pointer",
  // The inset shadow fills the clipped shape with the mark's color. Forced colors mode (Windows high contrast)
  // removes shadows, so the background color shows instead, in the system text color.
  "&::before": {
    content: "\"\"",
    width: theme.sizes[3.5],
    height: theme.sizes[3.5],
    boxShadow: `inset ${theme.sizes[4]} ${theme.sizes[4]} currentcolor`,
    backgroundColor: "CanvasText",
    clipPath: "polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%)",
    transform: "scale(0)",
    transition: theme.transitions.transform,
    // Reduced-motion users get the mark at once, without the scale animation.
    "@reducedMotion": { transition: "none" },
  },
  "&:checked": {
    backgroundColor: colors.primaryFillColor,
    borderColor: colors.primaryFillColor,
  },
  "&:checked::before": {
    transform: "scale(1)",
  },
  "&:indeterminate": {
    backgroundColor: colors.primaryFillColor,
    borderColor: colors.primaryFillColor,
  },
  // A dash instead of the checkmark. This selector has one more pseudo-class than "&::before", so its clip path
  // wins whatever the stylesheet order.
  "&:indeterminate::before": {
    clipPath: "inset(40% 0)",
    transform: "scale(1)",
  },
} satisfies StyleObject;

// "type" is omitted because this component is always a checkbox.
// "class" and "style" are omitted because the component manages its own classes via css().
type CheckboxProps = Omit<ComponentProps<"input">, "type" | "class" | "style" | "children"> & {
  // The text next to the box. Without it, pass `aria-label` so screen readers can name the checkbox.
  label?: JSX.Element;
  // Shows a dash instead of a checkmark, such as for a "select all" checkbox when only some rows are selected.
  // A click clears it in the DOM, so set it to false in `onChange`.
  indeterminate?: boolean;
  // Styles for the <label> that wraps the box and the text, such as a margin.
  cssOverrides?: StyleObject;
};

export function Checkbox(props: CheckboxProps) {
  const rest = omit(props, "label", "indeterminate", "cssOverrides");

  return (
    // The <label> wraps the input, so a click on the text toggles the checkbox without an `id` and `for` pair.
    <label
      class={css(
        labelStyles,
        // Solid types `disabled` as `boolean | ""`, and css() doesn't accept "".
        !!props.disabled && disabledLabelStyles,
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
    >
      {/* `indeterminate` is a DOM property with no HTML attribute. Browsers report it to screen readers as "mixed". */}
      <input {...rest} type="checkbox" prop:indeterminate={!!props.indeterminate} class={css(elementStyles.checkableStyles, checkboxStyles)} />
      {props.label}
    </label>
  );
}
