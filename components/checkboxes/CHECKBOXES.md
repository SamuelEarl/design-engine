# Checkboxes

NOTE: Some checkbox styles were taken from this article: https://moderncss.dev/pure-css-custom-checkbox-style/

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

`cssOverrides` can't change the box or the mark. To change the parts that Checkbox shares with RadioButton and the text fields, edit `checkableStyles` or `fieldStyles` in `src/design-engine/styles/elements.styles.ts`. To change the size, the mark, or the checked and indeterminate styles, edit `checkboxStyles` in `Checkbox.tsx`.

<br />

## Native attributes

The other `<input>` attributes (`name`, `value`, `checked`, `disabled`, `required`, `form`, `id`, `ref`, `aria-*`, `data-*`, and so on) and event handlers such as `onChange` and `onInput` pass through to the `<input>`. The component always sets `type="checkbox"`.

<br />

## Implementation

The `<input>` draws the box itself. `appearance: none` removes the browser's checkbox, and two style objects draw a new one. The input stays in the page, so it keeps keyboard focus and screen reader support, and the `:checked`, `:indeterminate`, `:disabled`, and `:focus-visible` styles apply to it directly.

The input calls `css(elementStyles.checkableStyles, checkboxStyles)`. `checkableStyles` sets the background, border, border radius, focus outline, hover shadow, and disabled styles. It reads each value from `fieldStyles`, so the box follows the text fields. It leaves out the field's transparent `:focus-visible` background, so a checked box keeps its fill while it has keyboard focus. `checkboxStyles` sets the size, the mark, and the checked and indeterminate styles.

The input's `::before` draws the mark. It's a square that `clip-path` cuts into a checkmark. `display: grid` and `placeContent: center` on the input center it in the box. The technique comes from [Pure CSS custom checkbox style](https://moderncss.dev/pure-css-custom-checkbox-style/).

| Style key | Effect |
|-----------|--------|
| `"&::before"` | Draws the checkmark at `scale(0)`, so it's hidden, and sets the `theme.transitions.transform` transition. Its `"@reducedMotion"` style turns that transition off |
| `"&:checked::before"` | Scales the checkmark to full size. The `"&::before"` transition animates the change |
| `"&:indeterminate::before"` | Changes the clip path to a horizontal bar and scales it to full size |

`"&:indeterminate::before"` has one more pseudo-class than `"&::before"`, so its clip path wins whatever the order of the two rules in the stylesheet. A checkbox that is both checked and indeterminate shows the dash.

The mark is filled by an inset `box-shadow` in `currentcolor`. The input sets `color` to the primary text color, so the mark follows light and dark mode. The `:disabled` styles set `color` to the disabled text color, so the mark dims too. Windows high contrast mode removes box shadows, so the mark's `backgroundColor` of `CanvasText` shows instead, in the system text color.

The hover shadow uses the `"&:where(label:hover *)"` style key. That key matches the input when the pointer is over its `<label>`. `:where()` adds no specificity, so the `:disabled` rule wins over it.

For people who set reduced motion in their OS, the `"@reducedMotion": { transition: "none" }` style in `"&::before"` turns the transition off, so the checkmark appears without the scale animation. `preflight.css` stops only animations, so each component turns off its own transitions. The radio button uses the same transition token, so the two controls animate the same way.

<br />

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `label` | `JSX.Element` | None | The content next to the box. Without it, pass `aria-label`. |
| `indeterminate` | `boolean` | `false` | Shows a dash and sets the input's `indeterminate` DOM property |
| `cssOverrides` | `StyleObject` | None | Styles for the `<label>` that override its built-in styles |
| `...rest` | `Omit<ComponentProps<"input">, "type" \| "class" \| "style" \| "children">` | None | Other `<input>` attributes, including `name`, `value`, `checked`, `disabled`, and `onChange` |
