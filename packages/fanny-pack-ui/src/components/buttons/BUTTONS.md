# Buttons

---

## Example usage

```tsx
import { Button } from "@/components";

<Button variant="secondary" size="md">
  Secondary Button
</Button>
```

<br />

## Variants

`variant` takes `"primary"`, `"secondary"`, or `"tertiary"`. It defaults to `"primary"`.

```tsx
<Button>Primary (default)</Button>
<Button variant="secondary">Secondary</Button>
<Button variant="tertiary">Tertiary</Button>
```

<br />

## Hollow

When `hollow` is true, the background is transparent and the text color matches the variant's fill color. The border keeps the fill color.

```tsx
<Button hollow>Primary hollow</Button>
<Button variant="secondary" hollow>Secondary hollow</Button>
<Button variant="tertiary" hollow>Tertiary hollow</Button>
```

<br />

## Sizes

`size` defaults to `"md"`.

```tsx
<Button size="xs">Extra small</Button>
<Button size="sm">Small</Button>
<Button size="md">Medium (default)</Button>
<Button size="lg">Large</Button>
<Button size="xl">Extra large</Button>
```

The icon sizes use the same padding on all sides, so a button with only an icon is square.

```tsx
<Button size="xsIcon"><MyIcon /></Button>
<Button size="smIcon"><MyIcon /></Button>
<Button size="mdIcon"><MyIcon /></Button>
<Button size="lgIcon"><MyIcon /></Button>
<Button size="xlIcon"><MyIcon /></Button>
```

<br />

## Width

`width` takes `"auto"`, `"100%"`, or `"fit-content"`. Without it, the button sets no width.

```tsx
<Button width="100%">Full width</Button>
<Button width="fit-content">Fit content</Button>
```

<br />

## Disabled and loading

`disabled` applies the disabled styles and blocks clicks. `isLoading` also disables the button, and adds an animated loading line across the bottom. You don't need to set `disabled` with it.

```tsx
// Disabled styles, blocks clicks
<Button disabled>Save</Button>

// Disabled styles, blocks clicks, shows the loading line
<Button isLoading>Save</Button>
```

### Example usage

```tsx
import { createSignal } from "solid-js";
import { RiSystemDownload2Line as RiSaveLine } from "solid-icons/ri";

const [isSaving, setIsSaving] = createSignal(false);

<Button
  isLoading={isSaving()}
  onClick={() => {
    setIsSaving(true);
    setTimeout(() => setIsSaving(false), 5000);
  }}
>
  <RiSaveLine />
  Save
</Button>
```

<br />

## Style overrides

The component doesn't accept `class`. Pass a style object to `cssOverrides` instead. `css()` adds it last, so its values win over the built-in styles.

```tsx
<Button cssOverrides={{ marginTop: theme.sizes[4] }}>Save</Button>
```

<br />

## Click handler and native attributes

`onClick` and the standard `<button>` attributes (`type`, `id`, `name`, `form`, `aria-*`, `data-*`, and so on) pass through to the `<button>` element.

```tsx
<Button type="submit" onClick={() => console.log("submitted")}>
  Submit
</Button>

<Button
  type="button"
  id="login-btn"
  aria-label="Log in to your account"
  onClick={handleLogin}
>
  Log in
</Button>
```

<br />

## Implementation

`Button.tsx` builds its class with one `css()` call. It passes these style objects in this order:

1. `btnBaseStyles` from `Button.styles.ts`. These are the layout, border, outline, and disabled styles that every button shares. The outline color changes over 150ms, and an `"@reducedMotion"` style turns that transition off for people who set reduced motion in their OS.
2. `btnVariantStyles[variant]` from `Button.styles.ts`. This sets the fill, text, and border colors, and the hover, active, and focus styles.
3. `hollowBtnStyles[variant]` from `Button.styles.ts`, only when `hollow` is true. This makes the background transparent and sets the text color.
4. `elementStyles.buttonSizes[size]` from `src/design-engine/styles/elements.styles.ts`. This sets the font size, padding, and gap.
5. `elementStyles.widthStyles[width]` from `src/design-engine/styles/elements.styles.ts`, only when `width` is set.
6. `loadingStyles` from `Button.tsx`, only when `isLoading` is true.
7. `cssOverrides`.

The button styles live in `Button.styles.ts` so that `ButtonLink` can import them. The design-engine build fails if a component imports a style from a file that doesn't end in `.styles.ts`.

<br />

## Adding a variant

The `variant` prop type is `keyof typeof btnVariantStyles`, so a new key in `btnVariantStyles` becomes a valid variant. Add the matching key to `hollowBtnStyles` too. Otherwise TypeScript reports an error where `Button.tsx` and `ButtonLink.tsx` index `hollowBtnStyles`.

```ts
// Button.styles.ts
export const btnVariantStyles = {
  // ...existing variants
  danger: {
    backgroundColor: colors.dangerFillColor,
    color: colors.dangerTextColor,
    borderColor: colors.dangerFillColor,
    "&:hover": { backgroundColor: colors.dangerFillColorHovered },
    "&:active": { backgroundColor: colors.dangerFillColorHovered },
    "&:focus-visible": { outlineColor: colors.dangerFillColor },
  },
} satisfies Record<string, StyleObject>;

export const hollowBtnStyles = {
  // ...existing variants
  danger: { backgroundColor: "transparent", color: colors.dangerFillColor },
} satisfies Record<string, CSSProperties>;
```

The `danger` color tokens in this example don't exist yet. Add them to `src/design-engine/styles/theme.ts` first.

## Adding a size

Sizes come from `buttonSizes` in `src/design-engine/styles/elements.styles.ts`. A new key there becomes a valid `size` for both `Button` and `ButtonLink`.

## Adding a width

Widths come from the `Width` type in `src/design-engine/styles/elements.styles.ts`. Add the value to `Width`, then add a matching entry to `widthStyles` in the same file. `widthStyles` is typed as `Record<Width, StyleObject>`, so TypeScript reports the missing entry until you add it.

<br />

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `variant` | `"primary" \| "secondary" \| "tertiary"` | `"primary"` | Color variant |
| `size` | `keyof typeof elementStyles.buttonSizes` | `"md"` | Font size and padding |
| `hollow` | `boolean` | `false` | Makes the background transparent and sets the text to the fill color |
| `width` | `"auto" \| "100%" \| "fit-content"` | None | Sets the button's width |
| `disabled` | `boolean` | `false` | Applies disabled styles and blocks clicks |
| `isLoading` | `boolean` | `false` | Disables the button and shows a loading line across the bottom |
| `cssOverrides` | `StyleObject` | None | Styles that override the built-in styles |
| `...rest` | `Omit<ComponentProps<"button">, "class">` | None | Other `<button>` attributes, including `onClick` |
