# FieldWrapper

`FieldWrapper` renders a field's label, the field itself, a description, and an error message, and links them for screen readers. Field components such as `TextInput` and `CurrencyInput` use it to support their `label`, `description`, and `error` props.

`src/components/index.tsx` exports it, so a component outside `src/components` can import it from `@/components`. Components inside `src/components` import it from its own file, as in the example below. `index.tsx` imports those components, so an import back through `index.tsx` is a circular import.

---

## Example usage

A field component passes its props to `FieldWrapper` and renders its control in the function child. The function gets the attributes that link the control to the label, description, and error. Spread them on the control.

```tsx
import { FieldWrapper } from "@/components/field-wrappers/FieldWrapper";

export function TextArea(props: TextAreaProps) {
  const rest = omit(props, "label", "description", "error", "id", "aria-describedby");

  return (
    <FieldWrapper
      id={props.id}
      label={props.label}
      description={props.description}
      error={props.error}
      describedBy={props["aria-describedby"]}
    >
      {(control) => <textarea {...control} {...rest} />}
    </FieldWrapper>
  );
}
```

`FieldWrapper` renders this. The real ids come from `createUniqueId()`.

```html
<div>
  <label for="cl-1">Price</label>
  <input id="cl-1" aria-describedby="cl-2 cl-3" aria-invalid="true" />
  <p id="cl-2">Before tax</p>
  <p id="cl-3">Required</p>
</div>
```

<br />

## The control attributes

The function child gets an object of type `FieldControlProps`:

| Attribute | Value |
|-----------|-------|
| `id` | The `id` prop, or an id that `FieldWrapper` makes with `createUniqueId()` |
| `aria-describedby` | The ids from `describedBy`, then the description's id and the error's id when they render. `undefined` when there are none. |
| `aria-invalid` | `"true"` while `error` is set, and `undefined` otherwise |

The object uses getters, so the spread stays reactive. When `error` changes, `aria-invalid` and `aria-describedby` change with it.

Remove `id` and `aria-describedby` from `rest` and pass them to `FieldWrapper` as `id` and `describedBy`. Otherwise the spread of `rest` replaces the values in `control`, and the label, description, and error lose their links to the control.

<br />

## Label

`label` renders a `<label for>` above the control. Without it, `FieldWrapper` renders no `<label>`, and the parent should pass `aria-label` to the field component instead.

```tsx
<CurrencyInput label="Price" value={price()} onValueChange={setPrice} />
<CurrencyInput aria-label="Price" value={price()} onValueChange={setPrice} />
```

<br />

## Description

`description` is help text for the field. It tells the user what to enter or how the value is used, such as "Before tax" under a price. It isn't the field's name, which is the label's job, and it isn't an error.

```tsx
<TextInput label="SKU" description="Letters and numbers only, such as AB1234" />
```

`FieldWrapper` does two things with it:

1. It renders a `<p>` under the control in the muted text color and a smaller font.
2. It puts the `<p>`'s id in the control's `aria-describedby`. When the user tabs into the field, a screen reader reads the label and then the description, such as "SKU, edit text, Letters and numbers only, such as AB1234". Without the link, a screen reader user would hear the text only by moving past the field and finding it.

Don't use a placeholder for this. A placeholder disappears once the user types, is often too low in contrast to read, and screen readers don't announce it reliably. The description stays visible and is announced every time the field gets focus.

<br />

## Error

`error` shows a message under the control and marks the control as invalid. `FieldWrapper` doesn't validate anything. Your form code or form validator decides whether the field is valid and passes the message for that field to `error`. While `error` has a value, `FieldWrapper`:

1. Renders a `<p>` with the message under the description, in the normal text color. Fields don't get separate error colors (see the note in `src/components/index.tsx`).
2. Puts the `<p>`'s id in the control's `aria-describedby`, so a screen reader reads the message with the field.
3. Sets `aria-invalid="true"` on the control, so a screen reader says the field is invalid.

When `error` is `undefined` or an empty string, all three go away.

```tsx
const [errors, setErrors] = createSignal<{ sku?: string }>({}, { name: "productErrors" });

function handleSubmit(event: SubmitEvent) {
  event.preventDefault();
  // Replace this with your validator. Set a message for each invalid field.
  setErrors(sku().trim() === "" ? { sku: "Enter a SKU." } : {});
}

<form onSubmit={handleSubmit}>
  <TextInput label="SKU" error={errors().sku} value={sku()} onInput={(event) => setSku(event.currentTarget.value)} />
</form>
```

A screen reader reads the error when the field gets focus. It doesn't announce the error when it first appears, because the error `<p>` isn't a live region. After a failed submit, move focus to the first invalid field so screen reader users hear the error.

<br />

## Text and markup

`label`, `description`, and `error` are `JSX.Element`, so they can hold a string or markup such as a link. Each one renders only while it has a value.

<br />

## Extra describedBy ids

`describedBy` adds ids to the front of `aria-describedby`. Use it for an `aria-describedby` the parent passed, and for any text the field component renders itself. `CurrencyInput` uses it for the parent's ids and for its hidden currency name:

```tsx
describedBy={[props["aria-describedby"], currencyNameId].filter(Boolean).join(" ")}
```

<br />

## Layout

The wrapper `<div>` is a flex column with a `sizes[1]` gap. `alignItems: "flex-start"` keeps the control at its own width, so the field component's `width` prop still sets the width. Without it, the column would stretch the control to the full width.

<br />

## Implementation

`FieldWrapper.tsx` makes three ids with `createUniqueId()`. One is the fallback control id, one is the description's id, and one is the error's id. It uses `<Show>` to render the label, description, and error only when they have a value.

The styles are in `FieldWrapper.tsx` and use theme tokens:

1. `fieldWrapperStyles` for the flex column.
2. `labelStyles` sets `colors.textColor` and a font weight of 500.
3. `descriptionStyles` sets `colors.mutedTextColor` and `sizes[3.5]`.
4. `errorStyles` sets `colors.textColor` and `sizes[3.5]`.

<br />

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `id` | `string \| false` | A generated id | The control's id. The `<label for>` uses it. |
| `label` | `JSX.Element` | None | A visible label above the control |
| `description` | `JSX.Element` | None | Help text under the control. Screen readers read it with the field. |
| `error` | `JSX.Element` | None | The validation message for the field, shown under the control. Also sets `aria-invalid`. |
| `describedBy` | `string \| false` | None | More ids to add to the control's `aria-describedby` |
| `children` | `(control: FieldControlProps) => JSX.Element` | Required | Renders the control. Spread `control` on it. |
