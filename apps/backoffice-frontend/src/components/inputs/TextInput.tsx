import { omit } from "solid-js";
import type { ComponentProps, JSX } from "@solidjs/web";
import { css, elementStyles, type StyleObject } from "@/design-engine";
import type { Width } from "@/components/types";
import { FieldWrapper } from "@/components/field-wrappers/FieldWrapper";

// "width" is omitted because the HTML <input> element has a legacy "width" attribute
// (for <input type="image">) typed as number, which conflicts with our width prop (a CSS string value).
// "size" is omitted for the same reason. The HTML attribute is a number of characters.
// "class" and "style" are omitted because the component manages its own class via css().
// "type" is omitted because the component always renders a text input.
// Omitting them at the type level makes it a compile (type) error to pass them, rather than
// silently dropping them at runtime.
type TextInputProps = Omit<ComponentProps<"input">, "width" | "size" | "class" | "style" | "children" | "type"> & {
  // The visible label. Without it, pass `aria-label` so screen readers can name the field.
  label?: JSX.Element;
  // Help text under the field.
  description?: JSX.Element;
  // An error message under the field. It also marks the field as invalid for screen readers.
  error?: JSX.Element;
  size?: keyof typeof elementStyles.fieldSizes;
  width?: Width;
  // Styles for the <input>.
  cssOverrides?: StyleObject;
};

export function TextInput(props: TextInputProps) {
  // "id" and "aria-describedby" go to FieldWrapper, which merges them into the attributes it passes to the <input>.
  const rest = omit(
    props,
    "label",
    "description",
    "error",
    "size",
    "width",
    "cssOverrides",
    "id",
    "aria-describedby",
  );

  return (
    <FieldWrapper
      id={props.id}
      label={props.label}
      description={props.description}
      error={props.error}
      describedBy={props["aria-describedby"]}
    >
      {(control) => (
        <input
          {...control}
          {...rest}
          type="text"
          class={css(
            elementStyles.fieldStyles,
            elementStyles.fieldSizes[props.size ?? "md"],
            props.width && elementStyles.widthStyles[props.width],
            // Last, so a parent's override always wins.
            props.cssOverrides,
          )}
        />
      )}
    </FieldWrapper>
  );
}
