# TextInput

`TextInput` is a plain text field. It renders an `<input type="text">` and uses `FieldWrapper` for the label, description, and error.

For money amounts, use `CurrencyInput` instead. See `CURRENCY_INPUT.md`.

---

## Example usage

```tsx
import { TextInput } from "@/components";

<TextInput label="Customer name" placeholder="Jane Smith" />
```

<br />

## Value and input handler

`value`, `onInput`, `onChange`, and the other `<input>` attributes pass through to the `<input>` element. Write the signal on every input, so Solid doesn't overwrite text the user is still typing.

```tsx
import { createSignal } from "solid-js";

const [name, setName] = createSignal("", { name: "customerName" });

<TextInput
  label="Customer name"
  value={name()}
  onInput={(event) => setName(event.currentTarget.value)}
/>
```

`type` is always `"text"`, so the component doesn't accept a `type` prop.

<br />

## Label, description, and error

`label` renders a `<label>` above the field. `description` renders help text under the field. `error` renders a message under the field and sets `aria-invalid="true"` on the `<input>`. The `<input>`'s `aria-describedby` lists the description and the error, so screen readers read them with the field.

```tsx
<TextInput
  label="Customer name"
  description="As it appears on the invoice"
  error={nameError()}
/>
```

When there is no visible label, such as a search box in a toolbar, pass `aria-label`:

```tsx
<TextInput aria-label="Search" placeholder="Search orders" />
```

`FieldWrapper` renders the label, the description, and the error. See `src/components/field-wrappers/FIELD_WRAPPER.md`.

<br />

## Sizes

`size` defaults to `"md"`.

```tsx
<TextInput aria-label="Extra small" size="xs" />
<TextInput aria-label="Small" size="sm" />
<TextInput aria-label="Medium" size="md" />
<TextInput aria-label="Large" size="lg" />
<TextInput aria-label="Extra large" size="xl" />
```

<br />

## Width

`width` takes `"auto"`, `"100%"`, or `"fit-content"`. Without it, the input sets no width.

```tsx
<TextInput label="Notes" width="100%" />
<TextInput label="SKU" width="fit-content" />
```

<br />

## Disabled

`disabled` applies the disabled styles and blocks input. Disable fields while a form loads. Fields don't get separate loading or error colors: a form disables its fields while it loads, and an error shows as a message under the field.

```tsx
<TextInput label="Customer name" disabled={isSaving()} />
```

<br />

## Style overrides

The component doesn't accept `class` or `style`. Pass a style object to `cssOverrides` instead. It styles the `<input>`. `css()` adds it last, so its values win over the built-in styles.

```tsx
<TextInput label="Customer name" cssOverrides={{ marginTop: theme.sizes[4] }} />
```

<br />

## Implementation

`TextInput.tsx` renders the `<input>` inside `FieldWrapper`. It passes `id` and `aria-describedby` to `FieldWrapper` instead of to the `<input>`, so `FieldWrapper` can merge them with the ids of the description and error.

The `<input>` builds its class with one `css()` call. It passes these style objects in this order:

1. `elementStyles.fieldStyles` from `src/design-engine/styles/elements.styles.ts`. These are the colors, border, outline, placeholder, hover, focus, and disabled styles that every field shares. On focus, the field shows a 1px outline in the primary fill color with a 3px offset, the same as `Checkbox` and `RadioButton`.
2. `elementStyles.fieldSizes[size]` from `src/design-engine/styles/elements.styles.ts`. This sets the font size and padding.
3. `elementStyles.widthStyles[width]` from `src/design-engine/styles/elements.styles.ts`, only when `width` is set.
4. `cssOverrides`.

<br />

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `label` | `JSX.Element` | None | A visible label above the field |
| `description` | `JSX.Element` | None | Help text under the field |
| `error` | `JSX.Element` | None | An error message under the field. Also sets `aria-invalid`. |
| `size` | `keyof typeof elementStyles.fieldSizes` | `"md"` | Font size and padding |
| `width` | `"auto" \| "100%" \| "fit-content"` | None | Sets the input's width |
| `disabled` | `boolean` | `false` | Applies disabled styles and blocks input |
| `cssOverrides` | `StyleObject` | None | Styles for the `<input>` that override the built-in styles |
| `...rest` | `Omit<ComponentProps<"input">, "width" \| "size" \| "class" \| "style" \| "children" \| "type">` | None | Other `<input>` attributes, such as `name`, `value`, `onInput`, and `aria-label` |

The `size` and `width` props replace the HTML `<input>` attributes of the same name. The HTML attributes are numbers, a width in characters and a width in pixels, so the props type leaves them out of `...rest` and adds the props above. `class` and `style` are left out because the component sets its own class. Use `cssOverrides` instead.

`id` and `aria-describedby` go to `FieldWrapper` instead of straight to the `<input>`. `FieldWrapper` puts `id` on the `<input>` and on the `<label for>`. It adds the ids from `aria-describedby` to the ids of the description and the error.
