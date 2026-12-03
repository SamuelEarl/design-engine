# Radio buttons

---

## Example usage

Give every radio button in a group the same `name`. A signal holds the selected value, `checked` reads it, and `onChange` sets it.

```tsx
import { createSignal } from "solid-js";
import { RadioButton } from "@/components";

const [size, setSize] = createSignal("sm");

<RadioButton name="size" value="sm" label="Small" checked={size() === "sm"} onChange={() => setSize("sm")} />
<RadioButton name="size" value="md" label="Medium" checked={size() === "md"} onChange={() => setSize("md")} />
<RadioButton name="size" value="lg" label="Large" checked={size() === "lg"} onChange={() => setSize("lg")} />
```

To render a group from a list, use `<For>`:

```tsx
import { createSignal, For } from "solid-js";

const sizes = [
  { value: "sm", label: "Small" },
  { value: "md", label: "Medium" },
  { value: "lg", label: "Large" },
];

const [size, setSize] = createSignal("sm");

<For each={sizes}>
  {(option) => (
    <RadioButton
      name="size"
      value={option.value}
      label={option.label}
      checked={size() === option.value}
      onChange={() => setSize(option.value)}
    />
  )}
</For>
```

<br />

## Label

`label` is the content next to the circle. It accepts text or JSX. Without `label`, the component shows `value`.

```tsx
<RadioButton name="size" value="Small" />

<RadioButton
  name="plan"
  value="pro"
  label={<span>Pro <small>($20 a month)</small></span>}
/>
```

The component wraps the `<input>` in the `<label>`, so a click on the label selects the radio button. You don't need an `id` and `for` pair.

<br />

## Disabled

`disabled` disables the input, applies the disabled styles to the circle, and dims the label text. A checked radio button that is disabled shows a dimmed dot.

```tsx
<RadioButton name="size" value="xl" label="Extra large" disabled />
```

<br />

## Hover and focus

When the pointer is anywhere over the label, the circle shows the `surface` box shadow. Disabled radio buttons show no shadow.

When the radio button has keyboard focus, the circle shows a 1px outline in the primary fill color with a 3px offset. The outline has 0 width at other times.

<br />

## Style overrides

The component doesn't accept `class` or `style`. Pass a style object to `cssOverrides` instead. The styles apply to the `<label>` that wraps the circle and the text. `css()` adds them last, so their values win over the built-in label styles.

```tsx
<RadioButton
  name="size"
  value="sm"
  label="Small"
  cssOverrides={{ marginBottom: theme.sizes[2] }}
/>
```

`cssOverrides` can't change the circle's styles. To change the parts that RadioButton shares with Checkbox and the text fields, edit `checkableStyles` or `fieldStyles` in `src/design-engine/styles/elements.styles.ts`. To change the size, the dot, or the checked styles, edit `radioStyles` in `RadioButton.tsx`.

<br />

## Native attributes

The other `<input>` attributes (`name`, `value`, `checked`, `disabled`, `required`, `form`, `id`, `aria-*`, `data-*`, and so on) and event handlers such as `onChange` and `onInput` pass through to the `<input>`. The component always sets `type="radio"`.

<br />

## Implementation

The `<input>` draws the circle itself. `appearance: none` removes the browser's radio button, and two style objects draw a new one. The input stays in the page, so it keeps keyboard focus and screen reader support, and the `:checked`, `:disabled`, and `:focus-visible` styles apply to it directly.

The input calls `css(elementStyles.checkableStyles, radioStyles)`. `checkableStyles` sets the background, border, focus outline, hover shadow, and disabled styles. It reads each value from `fieldStyles`, so the circle follows the text fields. It leaves out the field's transparent `:focus-visible` background, so a checked circle keeps its fill while it has keyboard focus. `radioStyles` sets the size, the dot, and the checked styles. Its `borderRadius: "50%"` comes later in `css()`, so it replaces the field border radius.

When the radio button is checked, the circle takes the primary fill color. The input's `::before` draws the dot. `display: grid` and `placeContent: center` on the input center it in the circle. The technique comes from [Pure CSS custom styled radio buttons](https://moderncss.dev/pure-css-custom-styled-radio-buttons/).

| Style key | Effect |
|-----------|--------|
| `"&::before"` | Draws the dot at `scale(0)`, so it's hidden, and sets the `theme.transitions.transform` transition. Its `"@reducedMotion"` style turns that transition off |
| `"&:checked::before"` | Scales the dot to full size. The `"&::before"` transition animates the change |

The dot is filled by an inset `box-shadow` in `currentcolor`. The `:checked` style sets `color` to the primary text color. The `:disabled` style sets `color` to the disabled text color, so the dot dims when the radio button is disabled. Windows high contrast mode removes box shadows, so the dot's `backgroundColor` of `CanvasText` shows instead, in the system text color.

For people who set reduced motion in their OS, the `"@reducedMotion": { transition: "none" }` style in `"&::before"` turns the transition off, so the dot appears without the scale animation. `preflight.css` stops only animations, so each component turns off its own transitions. The checkbox uses the same transition token, so the two controls animate the same way.

The hover shadow uses the `"&:where(label:hover *)"` style key. That key matches the input when the pointer is over its `<label>`. `:where()` adds no specificity, so the `:disabled` rule wins over it.

<br />

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `label` | `JSX.Element` | `value` | The content next to the circle |
| `cssOverrides` | `StyleObject` | None | Styles for the `<label>` that override its built-in styles |
| `...rest` | `Omit<ComponentProps<"input">, "type" \| "class" \| "style" \| "children">` | None | Other `<input>` attributes, including `name`, `value`, `checked`, `disabled`, and `onChange` |
