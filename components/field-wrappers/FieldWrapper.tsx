import { createUniqueId, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { css, theme, type StyleObject } from "@/design-engine";

const { colors, sizes } = theme;

// A column, so the label sits above the control. `alignItems` keeps the control at its own width instead of
// stretching it, so a control's `width` prop still decides its width.
const fieldWrapperStyles = {
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: sizes[1],
} satisfies StyleObject;

const labelStyles = {
  color: colors.textColor,
  fontWeight: "500",
} satisfies StyleObject;

const descriptionStyles = {
  margin: "0",
  color: colors.mutedTextColor,
  fontSize: sizes[3.5],
} satisfies StyleObject;

// The normal text color: fields don't get separate error colors, because the message under the field shows the error.
const errorStyles = {
  margin: "0",
  color: colors.textColor,
  fontSize: sizes[3.5],
} satisfies StyleObject;

// The attributes that link a control to its label, description, and error message. Spread them on the control.
export type FieldControlProps = {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": "true" | undefined;
};

type FieldWrapperProps = {
  // The control's id. Without it, FieldWrapper makes one.
  id?: string | false;
  label?: JSX.Element;
  description?: JSX.Element;
  // Shows under the control and marks the control as invalid.
  error?: JSX.Element;
  // More ids to add to the control's `aria-describedby`, such as one the parent passed.
  describedBy?: string | false;
  children: (control: FieldControlProps) => JSX.Element;
};

// The shared layout for text fields: the label, the control, the description, and the error message.
// Field components use it to support their `label`, `description`, and `error` props.
export function FieldWrapper(props: FieldWrapperProps) {
  const fallbackId = createUniqueId();
  const descriptionId = createUniqueId();
  const errorId = createUniqueId();

  // Getters, so the spread on the control stays reactive when `error` or `description` changes.
  const control: FieldControlProps = {
    get id() {
      return props.id || fallbackId;
    },
    get "aria-describedby"() {
      const ids = [props.describedBy, props.description && descriptionId, props.error && errorId].filter(Boolean);
      return ids.length > 0 ? ids.join(" ") : undefined;
    },
    get "aria-invalid"() {
      return props.error ? "true" : undefined;
    },
  };

  return (
    <div class={css(fieldWrapperStyles)}>
      <Show when={props.label}>
        <label for={control.id} class={css(labelStyles)}>
          {props.label}
        </label>
      </Show>
      {props.children(control)}
      <Show when={props.description}>
        <p id={descriptionId} class={css(descriptionStyles)}>
          {props.description}
        </p>
      </Show>
      <Show when={props.error}>
        <p id={errorId} class={css(errorStyles)}>
          {props.error}
        </p>
      </Show>
    </div>
  );
}
