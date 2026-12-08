# CurrencyInput

`CurrencyInput` is a text field for money amounts. It stores the amount as an integer and shows it formatted as currency. It renders an `<input type="text">` and uses `FieldWrapper` for the label, description, and error.

It uses the same field styles, sizes, and widths as `TextInput`. See `TEXT_INPUT.md`.

---

## Example usage

```tsx
import { createSignal } from "solid-js";
import { CurrencyInput } from "@/components";

// $12.34, stored as 1234 cents
const [price, setPrice] = createSignal(1234, { name: "price" });

<CurrencyInput label="Price" value={price()} onValueChange={setPrice} />
```

<br />

## Value

`value` is an integer in the currency's minor unit. That's cents for USD, so `1234` shows as "$12.34". JPY has no minor unit, so `500` shows as "¥500". Storing integers avoids float errors such as `0.1 + 0.2`.

`onValueChange` gets the new integer when the user saves an edit. It doesn't run when the value didn't change. The component doesn't keep its own copy of the value, so the parent must pass the new value back through `value`.

<br />

## Editing

When the field doesn't have focus, it shows the formatted amount, such as "$1,234.56". On focus, it shows the plain amount, such as "1234.56", and selects it.

| Action | Result |
|--------|--------|
| Leave the field | Saves the edit |
| Enter | Saves the edit and leaves the field. A form still submits on Enter, and its submit handler reads the new value. |
| Escape | Cancels the edit and leaves the field |
| Empty text, then save | Saves `0` |
| Text that isn't an amount, such as "abc" or "-5", then save | Goes back to the last saved value |

The user can type the currency symbol, the currency code, group separators, and spaces. "$1,234.56", "USD 1234.56", and "1 234.56" all save as `123456`. Amounts with more decimal places than the currency has are rounded, so "0.295" saves as `30`.

<br />

## Locale and currency

`locale` defaults to `"en-US"` and `currency` defaults to `"USD"`. The locale sets the decimal and group separators, both in the formatted value and in the text the user types.

```tsx
// Shows "1.234,56 €" and accepts "1234,56"
<CurrencyInput label="Preis" locale="de-DE" currency="EUR" value={123456} onValueChange={setPrice} />

// Shows "¥500"
<CurrencyInput label="Price" currency="JPY" value={500} onValueChange={setPrice} />
```

<br />

## Label, description, and error

`label` renders a `<label>` above the field. `description` renders help text under the field. `error` renders a message under the field and sets `aria-invalid="true"` on the `<input>`. The `<input>`'s `aria-describedby` lists the description and the error, so screen readers read them with the field.

```tsx
<CurrencyInput
  label="Price"
  description="Before tax"
  error={priceError()}
  value={price()}
  onValueChange={setPrice}
/>
```

When there is no visible label, such as a price cell in a table, pass `aria-label`:

```tsx
<CurrencyInput aria-label="Price" value={price()} onValueChange={setPrice} />
```

`FieldWrapper` renders the label, the description, and the error. See `src/components/field-wrappers/FIELD_WRAPPER.md`.

<br />

## Text alignment

`textAlign` takes `"start"` or `"end"`. It defaults to `"end"`, so the amounts in a column line up. `start` and `end` follow the text direction, so they also work in right-to-left languages.

```tsx
<CurrencyInput label="Price" textAlign="start" value={price()} onValueChange={setPrice} />
```

<br />

## Sizes, width, and disabled

`size` takes `"xs"`, `"sm"`, `"md"`, `"lg"`, or `"xl"` and defaults to `"md"`. `width` takes `"auto"`, `"100%"`, or `"fit-content"`. Without it, the input sets no width. `disabled` applies the disabled styles and blocks input. Disable fields while a form loads. Fields don't get separate loading or error colors: a form disables its fields while it loads, and an error shows as a message under the field.

```tsx
<CurrencyInput label="Price" size="sm" width="100%" disabled={isSaving()} value={price()} onValueChange={setPrice} />
```

<br />

## Focus and blur handlers

`onFocus` and `onBlur` take plain functions. The component runs its own handler first and then calls yours. In `onBlur`, the edit is already saved.

```tsx
<CurrencyInput
  label="Price"
  value={price()}
  onValueChange={setPrice}
  onBlur={() => validatePrice()}
/>
```

The component handles `onInput`, `onChange`, and `onKeyDown` itself, so it doesn't accept them. Use `onValueChange` to read the value.

<br />

## Style overrides

The component doesn't accept `class` or `style`. Pass a style object to `cssOverrides` instead. It styles the `<input>`. `css()` adds it last, so its values win over the built-in styles.

```tsx
<CurrencyInput label="Price" value={price()} onValueChange={setPrice} cssOverrides={{ fontWeight: "bold" }} />
```

<br />

## Accessibility

- The component renders one `<input>` that it never replaces. The Svelte version swapped a text input for a number input on focus, which lost the screen reader's place.
- `inputmode="decimal"` shows a number keypad with a decimal key on phones.
- While the field has focus, it shows "1234.56" without a currency symbol. A hidden span with the currency name, such as "US Dollar", is in `aria-describedby`, so screen readers still announce the currency.
- `autocomplete="off"` stops the browser from suggesting unrelated past entries.

<br />

## Implementation

`CurrencyInput.tsx` keeps two signals. `editing` is true while the field has focus. `draft` holds the text the user is typing. The `<input>` shows `draft` while `editing` is true, and `formatIntegerToCurrency(value)` otherwise.

On focus, the component writes both signals and calls `flush()` before `select()`. Solid writes signal changes to the DOM on a microtask, so without `flush()`, `select()` would select the formatted text that is about to be replaced. On Enter, the component calls `blur()`, and the blur handler saves the edit. Then it calls `flush()` so the parent's new value is in place before the form's submit handler runs. On Escape, the component restores the draft and calls `flush()` before `blur()`. Without it, `draft()` would still return the canceled text, and the blur handler would save it.

The currency helpers live in `src/components/utils.ts`, and other code can import them:

- `formatIntegerToCurrency(integerValue, locale, currency)` returns the formatted string, such as "$12.34".
- `parseCurrencyToInteger(text, locale, currency)` returns the integer, `0` for empty text, or `null` for text that isn't an amount. It does the math on the digit strings, because `0.29 * 100` is `28.999999999999996`.
- `getCurrencyFractionDigits(locale, currency)` returns the number of decimal places, such as 2 for USD and 0 for JPY.

The `<input>` builds its class with one `css()` call. It passes these style objects in this order:

1. `elementStyles.fieldStyles` from `src/design-engine/styles/elements.styles.ts`. These are the colors, border, outline, placeholder, hover, focus, and disabled styles that every field shares. On focus, the field shows a 1px outline in the primary fill color with a 3px offset, the same as `Checkbox` and `RadioButton`.
2. `elementStyles.fieldSizes[size]` from `src/design-engine/styles/elements.styles.ts`. This sets the font size and padding.
3. `textAlignStyles[textAlign]` from `CurrencyInput.tsx`.
4. `elementStyles.widthStyles[width]` from `src/design-engine/styles/elements.styles.ts`, only when `width` is set.
5. `cssOverrides`.

`textAlignStyles` is a lookup object because the design-engine reads `css()` arguments at build time. A prop value such as `{ textAlign: props.textAlign }` fails the build.

<br />

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `value` | `number` | Required | The amount as an integer in the currency's minor unit, such as cents |
| `onValueChange` | `(value: number) => void` | None | Called with the new integer when the user saves a changed value |
| `locale` | `string` | `"en-US"` | Sets the separators and the currency name |
| `currency` | `string` | `"USD"` | An ISO 4217 currency code |
| `textAlign` | `"start" \| "end"` | `"end"` | Text alignment inside the field |
| `label` | `JSX.Element` | None | A visible label above the field |
| `description` | `JSX.Element` | None | Help text under the field |
| `error` | `JSX.Element` | None | An error message under the field. Also sets `aria-invalid`. |
| `onFocus` | `JSX.FocusEventHandler<HTMLInputElement, FocusEvent>` | None | Called after the component's focus handler |
| `onBlur` | `JSX.FocusEventHandler<HTMLInputElement, FocusEvent>` | None | Called after the component saves the edit |
| `size` | `keyof typeof elementStyles.fieldSizes` | `"md"` | Font size and padding |
| `width` | `"auto" \| "100%" \| "fit-content"` | None | Sets the input's width |
| `disabled` | `boolean` | `false` | Applies disabled styles and blocks input |
| `cssOverrides` | `StyleObject` | None | Styles for the `<input>` that override the built-in styles |
| `...rest` | `Omit<ComponentProps<"input">, ...>` | None | Other `<input>` attributes, such as `name` and `aria-label`. Leaves out `width`, `size`, `class`, `style`, `children`, `type`, `value`, `inputmode`, `onInput`, `onChange`, `onKeyDown`, `onFocus`, and `onBlur`. |

The `size` and `width` props replace the HTML `<input>` attributes of the same name. The HTML attributes are numbers, a width in characters and a width in pixels, so the props type leaves them out of `...rest` and adds the props above. `class` and `style` are left out because the component sets its own class. Use `cssOverrides` instead.

`value`, `onFocus`, and `onBlur` are left out of `...rest` because the props above replace them. `type`, `inputmode`, `onInput`, `onChange`, and `onKeyDown` are left out because the component sets them.

`id` and `aria-describedby` go to `FieldWrapper` instead of straight to the `<input>`. `FieldWrapper` puts `id` on the `<input>` and on the `<label for>`. It adds the ids from `aria-describedby` to the ids of the description and the error. The component also adds the id of the hidden currency name to `aria-describedby`.
