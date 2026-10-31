# Checkboxes

---

## Example usage

A signal holds the checked state, `checked` reads it, and `onChange` sets it.

```tsx
import { createSignal } from "solid-js";
import { Checkbox } from "@/components";

const [accepted, setAccepted] = createSignal(false);

<Checkbox
  name="terms"
  label="Accept terms"
  checked={accepted()}
  onChange={(event) => setAccepted(event.currentTarget.checked)}
/>
```

Without `checked`, the checkbox keeps its own state, like a plain `<input type="checkbox">`. A form reads its value on submit.

```tsx
<Checkbox name="newsletter" value="yes" label="Send me the newsletter" />
```

To render a list of checkboxes, use `<For>`:

```tsx
import { createSignal, For } from "solid-js";

const toppings = [
  { value: "cheese", label: "Cheese" },
  { value: "olives", label: "Olives" },
  { value: "peppers", label: "Peppers" },
];

const [selected, setSelected] = createSignal<string[]>([]);

<For each={toppings}>
  {(option) => (
    <Checkbox
      name="toppings"
      value={option.value}
      label={option.label}
      checked={selected().includes(option.value)}
      onChange={(event) =>
        setSelected((values) =>
          event.currentTarget.checked
            ? [...values, option.value]
            : values.filter((value) => value !== option.value),
        )
      }
    />
  )}
</For>
```

<br />

## Label

`label` is the content next to the box. It accepts text or JSX.

```tsx
<Checkbox label="Remember me" />

<Checkbox label={<span>I agree to the <a href="/terms">terms</a></span>} />
```

The component wraps the `<input>` in the `<label>`, so a click on the label toggles the checkbox. You don't need an `id` and `for` pair.

A checkbox without `label` has no name for screen readers. Pass `aria-label` instead:

```tsx
<Checkbox aria-label="Select row" />
```

<br />

## Indeterminate

`indeterminate` shows a dash instead of a checkmark. Use it for a "select all" checkbox when only some of the items are selected. Screen readers announce the checkbox as "mixed".

`indeterminate` is a DOM property, not an HTML attribute. The browser sets it to false when the user clicks the checkbox, but the prop keeps its old value. Set the signal to false in `onChange` so the two match.

```tsx
const rows = ["a", "b", "c"];
const [selected, setSelected] = createSignal<string[]>([]);

const allSelected = () => selected().length === rows.length;
const someSelected = () => selected().length > 0 && !allSelected();

<Checkbox
  label="Select all"
  checked={allSelected()}
  indeterminate={someSelected()}
  onChange={(event) => setSelected(event.currentTarget.checked ? rows : [])}
/>
```

In this example `indeterminate` comes from `selected()`, so `onChange` updates it.

<br />

## Disabled

`disabled` disables the input, applies the disabled styles to the box, and dims the label text. A checked checkbox that is disabled shows a dimmed checkmark.

```tsx
<Checkbox label="Accept terms" checked disabled />
```

<br />

## Hover and focus

When the pointer is anywhere over the label, the box shows the `surface` box shadow. Disabled checkboxes show no shadow.

When the checkbox has keyboard focus, the box shows a 1px outline in the primary fill color with a 3px offset. The outline has 0 width at other times, so a mouse click doesn't show it.

<br />

## Style overrides

The component doesn't accept `class` or `style`. Pass a style object to `cssOverrides` instead. The styles apply to the `<label>` that wraps the box and the text. `css()` adds them last, so their values win over the built-in label styles.

```tsx
<Checkbox
  label="Accept terms"
  cssOverrides={{ marginBottom: theme.sizes[2] }}
/>
```

`cssOverrides` can't change the box or the icons. To change them, edit `checkboxStyles` and `iconStyles` in `Checkbox.tsx`.

<br />

## Native attributes

The other `<input>` attributes (`name`, `value`, `checked`, `disabled`, `required`, `form`, `id`, `ref`, `aria-*`, `data-*`, and so on) and event handlers such as `onChange` and `onInput` pass through to the `<input>`. The component always sets `type="checkbox"`.

<br />

## Implementation

The `<input>` draws the box itself. `appearance: none` removes the browser's checkbox, and `checkboxStyles` draws a new one. The input stays in the page, so it keeps keyboard focus and screen reader support, and the `:checked`, `:indeterminate`, `:disabled`, and `:focus-visible` styles apply to it directly.

The CSS Engine can't nest a pseudo-element inside a pseudo-class, such as `::before` inside `:checked`. So the checkmark and the dash are two SVGs that come after the input. A `<span>` with `display: grid` puts the input and both SVGs in one grid cell, so the icons sit on top of the box. Both SVGs have `visibility: hidden` until a sibling selector shows one:

| Style key | Shows |
|-----------|-------|
| `":where(:checked:not(:indeterminate) + *)"` | The checkmark, when the input is checked and not indeterminate |
| `":where(:indeterminate ~ *)"` | The dash, when the input is indeterminate |
| `":where(:disabled ~ *)"` | Sets the icon color to the disabled text color |

The SVGs have `aria-hidden="true"`, so screen readers read only the input. They have `pointer-events: none`, so a click on an icon reaches the input under it.

The icons draw in `currentColor`. `iconStyles` sets `color` to the primary text color, so the checkmark follows light and dark mode. In Windows high contrast mode the icons take the system text color.

The hover shadow uses the `":where(label:hover *)"` style key. That key matches the input when the pointer is over its `<label>`. `:where()` adds no specificity, so the `:disabled` rule wins over it.

The checkmark has no animation. The CSS Engine has no `prefers-reduced-motion` query, so an animation would play for users who turned motion off.

<br />

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `label` | `JSX.Element` | None | The content next to the box. Without it, pass `aria-label`. |
| `indeterminate` | `boolean` | `false` | Shows a dash and sets the input's `indeterminate` DOM property |
| `cssOverrides` | `StyleObject` | None | Styles for the `<label>` that override its built-in styles |
| `...rest` | `Omit<ComponentProps<"input">, "type" \| "class" \| "style" \| "children">` | None | Other `<input>` attributes, including `name`, `value`, `checked`, `disabled`, and `onChange` |
