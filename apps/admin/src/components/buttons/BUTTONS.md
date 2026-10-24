# Buttons

---

## Example usage

```tsx
import { Button } from "@/components";

<Button
  variant="secondary"
  size="md"
>
  Secondary Button
</Button>
```

<br />

## Colors, hollow & widths

`colors`: Pass a variant name from `EColors` (e.g. `EColors.PRIMARY`). Defaults to `EColors.PRIMARY`.

`hollow`: `true` | `false` (default). When true, the button's background is transparent and the text color matches the border color.

`width`: `EWidth.Auto` (default), `EWidth.Full`, `EWidth.FitContent`

```tsx
import { Button, EColors, EWidth } from "@/components";

<Button>Primary (default)</Button>
<Button variant="secondary">Secondary</Button>
<Button variant="danger">Danger</Button>
<Button variant="success">Success</Button>
<Button variant="warning">Warning</Button>
<Button variant="info">Info</Button>
<Button variant="tertiary">Tertiary</Button>

<Button hollow>Primary Hollow</Button>
<Button variant="secondary" hollow>Secondary Hollow</Button>
<Button variant="white" hollow>White Hollow</Button>

<Button width={EWidth.Full}>Full width</Button>
```

<br />

## White button

`EColors.WHITE` is a white button with no visible border — the border effect comes from the `shadow.button` token already applied in `buttonBase`. Background color shifts on hover and active give tactile feedback.

```tsx
<Button variant="white">Continue with Email</Button>
```

| State   | Background     |
|---------|----------------|
| Default | white          |
| Hover   | `slate.100`     |
| Active  | `slate.200`     |

<br />

## Disabled & loading

Set both `disabled` and `isLoading` to disable the button and display a loading indicator across the bottom of the button. Without `isLoading`, a disabled button just displays with disabled styles.

```tsx
// Disabled styles and blocks interaction
<Button disabled>Save</Button>

// Disabled styles, blocks interaction, displays loading indicator
<Button disabled isLoading>Save</Button>
```

### Example usage

```tsx
import { createSignal } from "solid-js";
import { RiSystemDownload2Line as RiSaveLine } from "solid-icons/ri";

const [isSaving, setIsSaving] = createSignal(false);

<Button
  disabled={isSaving()}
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

## Click handler & native attributes

`onClick` and all standard `<button>` attributes (`type`, `id`, `name`, `form`, `aria-*`, `data-*`, etc.) pass straight through as rest props.

```tsx
<Button
  type="submit"
  onClick={() => console.log("submitted")}
>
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

## Variants & Sizes

```tsx
import { Button } from "@/components";

<Button variant="primary">Primary</Button>
<Button variant="secondary">Secondary</Button>
<Button variant="tertiary">Tertiary</Button>
<Button variant="success">Success</Button>
<Button variant="danger">Danger</Button>
<Button variant="info">Info</Button>
<Button variant="warning">Warning</Button>
<Button variant="white">White</Button>
```

```tsx
import { Button } from "@/components";

<Button size="xs">Extra Small</Button>
<Button size="sm">Small</Button>
<Button size="md">Medium (default)</Button>
<Button size="lg">Large</Button>
<Button size="xl">Extra Large</Button>
```

Icon button sizes use equal padding on all sides to produce a square button:

```tsx
<Button size="xsIcon"><MyIcon /></Button>
<Button size="smIcon"><MyIcon /></Button>
<Button size="mdIcon"><MyIcon /></Button>
<Button size="lgIcon"><MyIcon /></Button>
<Button size="xlIcon"><MyIcon /></Button>
```

<br />

## Implementation

Styles are generated using Panda CSS's `css()` function and combined at render time with `cx()`. Each styling concern is a plain TypeScript lookup object keyed by the variant value:

- `buttonBase` — base styles shared by all buttons
- `colorStyles` — one entry per `EColors` value, sets `bg`, `color`, `borderColor`, and the hover/focus outline color
- `hollowStyles` — one entry per `EColors` value, overrides `bg` and `color` for hollow mode
- `sizeStyles` — one entry per `ESizes` value, sets `fontSize`, padding, and `gap`
- `widthStyles` — one entry per `EWidth` value, sets `width`
- `loadingStyles` — overrides `":disabled"` to show the loading bar animation

`hollow` is a plain conditional in `cx()`: if `props.hollow` is true, the matching `hollowStyles` entry is added after the base color class, which overrides the background and text color. There are no compound variants.

The `class` prop is not accepted. To apply one-off styles, add a new variant instead. Panda CSS resolves conflicting atomic classes by stylesheet order rather than DOM order, so a passed class is not guaranteed to override the component's built-in styles.

<br />

## Adding new variants

All variants are defined in two files: `colors-and-sizes.ts` holds the enum values, and `Button.tsx` maps each value to a Panda CSS class string. The lookup objects are typed as `Record<EColors, string>`, `Record<ESizes, string>`, and `Record<EWidth, string>`, so TypeScript will error on any missing entry and point you to both places.

### Adding a color

1. Add the value to `EColors` in `colors-and-sizes.ts`:

```ts
export enum EColors {
  // ...existing values
  BRAND = "brand",
}
```

2. Add entries to both `colorStyles` and `hollowStyles` in `Button.tsx`:

```ts
const colorStyles: Record<EColors, string> = {
  // ...existing entries
  [EColors.BRAND]: css({
    backgroundColor: "brand",
    color: "brand.contrast",
    borderColor: "brand",
    ":hover": { outlineColor: "brand" },
    ":focus-visible": { outlineColor: "brand" },
  }),
};

const hollowStyles: Record<EColors, string> = {
  // ...existing entries
  [EColors.BRAND]: css({ backgroundColor: "transparent", color: "brand" }),
};
```

### Adding a size

1. Add the value to `ESizes` in `colors-and-sizes.ts`:

```ts
export enum ESizes {
  // ...existing values
  TWO_XL = "2xl",
}
```

2. Add an entry to `sizeStyles` in `Button.tsx`:

```ts
const sizeStyles: Record<ESizes, string> = {
  // ...existing entries
  [ESizes.TWO_XL]: css({ fontSize: "{sizes.7}", py: "{sizes.5}", px: "{sizes.9}", gap: "{sizes.7}" }),
};
```

### Adding a width

1. Add the value to `EWidth` in `colors-and-sizes.ts`:

```ts
export enum EWidth {
  // ...existing values
  Half = "half",
}
```

2. Add an entry to `widthStyles` in `Button.tsx`:

```ts
const widthStyles: Record<EWidth, string> = {
  // ...existing entries
  [EWidth.Half]: css({ width: "50%" }),
};
```

<br />

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `colors` | `TColors` | `EColors.PRIMARY` | Button color variant |
| `size` | `TSizes` | `ESizes.MD` | Button size variant |
| `hollow` | `boolean` | `false` | When true, the background is transparent and the text color matches the border color |
| `width` | `EWidth` | `EWidth.Auto` | `Auto` sizes to content; `Full` sets `width: 100%`; `FitContent` sets `width: fit-content` |
| `disabled` | `boolean` | `false` | Disables the button |
| `isLoading` | `boolean` | `false` | When set alongside `disabled`, shows a loading indicator across the bottom of the button |
| `onClick` | `EventHandlerUnion<HTMLButtonElement, MouseEvent>` | — | Click handler; forwarded directly |
| `...rest` | `Omit<ComponentProps<"button">, "class">` | — | All standard button attributes except `class`, spread onto the DOM element |
