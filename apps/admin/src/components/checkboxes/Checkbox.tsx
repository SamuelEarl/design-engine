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

// The box and its icons share one grid cell, so the icons sit on top of the box.
const boxStyles = {
  display: "grid",
  flexShrink: "0",
} satisfies StyleObject;

// The input itself draws the box. `appearance: none` removes the browser's checkbox, so the input keeps its
// keyboard focus and screen reader behavior, and `:checked`, `:indeterminate`, `:disabled`, and `:focus-visible`
// style it directly.
const checkboxStyles = {
  appearance: "none",
  gridArea: "1 / 1",
  width: theme.sizes[6],
  height: theme.sizes[6],
  margin: "0",
  border: theme.borders.tertiaryBorder,
  borderRadius: theme.borders.borderRadius,
  backgroundColor: colors.canvasBackgroundColor,
  outlineWidth: theme.sizes[0],
  outlineStyle: theme.outlines.outlineStyle,
  outlineColor: colors.primaryFillColor,
  outlineOffset: theme.outlines.outlineOffset,
  cursor: "pointer",
  // Shows the shadow when the pointer is anywhere over the label, not only over the box.
  // `:where()` adds no specificity, so the `:disabled` rule below still wins.
  ":where(label:hover *)": {
    boxShadow: theme.boxShadows.surface,
  },
  ":focus-visible": {
    outlineWidth: theme.outlines.outlineWidth,
  },
  ":checked": {
    backgroundColor: colors.primaryFillColor,
    borderColor: colors.primaryFillColor,
  },
  ":indeterminate": {
    backgroundColor: colors.primaryFillColor,
    borderColor: colors.primaryFillColor,
  },
  ":disabled": {
    ...elementStyles.disabledStyles,
    boxShadow: "none",
  },
} satisfies StyleObject;

// The icons come after the input, so sibling selectors show them from the input's state.
// `pointer-events: none` sends clicks and hovers on an icon to the input under it.
const iconStyles = {
  gridArea: "1 / 1",
  width: theme.sizes[6],
  height: theme.sizes[6],
  color: colors.primaryTextColor,
  pointerEvents: "none",
  visibility: "hidden",
  ":where(:disabled ~ *)": {
    color: colors.disabledTextColor,
  },
} satisfies StyleObject;

const checkmarkStyles = {
  ":where(:checked:not(:indeterminate) + *)": {
    visibility: "visible",
  },
} satisfies StyleObject;

const dashStyles = {
  ":where(:indeterminate ~ *)": {
    visibility: "visible",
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
      <span class={css(boxStyles)}>
        {/* `indeterminate` is a DOM property with no HTML attribute. Browsers report it to screen readers as "mixed". */}
        <input {...rest} type="checkbox" prop:indeterminate={!!props.indeterminate} class={css(checkboxStyles)} />
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
          class={css(iconStyles, checkmarkStyles)}
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
          class={css(iconStyles, dashStyles)}
        >
          <line x1="6" y1="12" x2="18" y2="12" />
        </svg>
      </span>
      {props.label}
    </label>
  );
}
