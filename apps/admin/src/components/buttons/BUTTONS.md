# Buttons

---

## Example usage

```tsx
import { Button, EColors, ESizes } from "@/components";

<Button
  colors={EColors.SECONDARY}
  sizes={ESizes.MD}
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
<Button colors={EColors.SECONDARY}>Secondary</Button>
<Button colors={EColors.DANGER}>Danger</Button>
<Button colors={EColors.SUCCESS}>Success</Button>
<Button colors={EColors.WARNING}>Warning</Button>
<Button colors={EColors.INFO}>Info</Button>
<Button colors={EColors.TERTIARY}>Tertiary</Button>

<Button hollow>Primary Hollow</Button>
<Button colors={EColors.SECONDARY} hollow>Secondary Hollow</Button>

<Button width={EWidth.Full}>Full width</Button>
```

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

## Colors & sizes

Use a preset from `EColors`:

```tsx
import { Button, EColors } from "@/components";

<Button colors={EColors.PRIMARY}>Primary</Button>
<Button colors={EColors.SECONDARY}>Secondary</Button>
<Button colors={EColors.TERTIARY}>Tertiary</Button>
<Button colors={EColors.SUCCESS}>Success</Button>
<Button colors={EColors.DANGER}>Danger</Button>
<Button colors={EColors.INFO}>Info</Button>
<Button colors={EColors.WARNING}>Warning</Button>
```

Use a preset from `ESizes`:

```tsx
import { Button, ESizes } from "@/components";

<Button sizes={ESizes.XS}>Extra Small</Button>
<Button sizes={ESizes.SM}>Small</Button>
<Button sizes={ESizes.MD}>Medium (default)</Button>
<Button sizes={ESizes.LG}>Large</Button>
<Button sizes={ESizes.XL}>Extra Large</Button>
```

Icon button sizes use equal padding on all sides to produce a square button:

```tsx
<Button sizes={ESizes.XS_ICON}><MyIcon /></Button>
<Button sizes={ESizes.SM_ICON}><MyIcon /></Button>
<Button sizes={ESizes.MD_ICON}><MyIcon /></Button>
<Button sizes={ESizes.LG_ICON}><MyIcon /></Button>
<Button sizes={ESizes.XL_ICON}><MyIcon /></Button>
```

<br />

## Implementation

Styles are generated using Panda CSS's `css()` function and combined at render time with `cx()`. Each styling concern is a plain TypeScript lookup object keyed by the variant value:

- `buttonBase` — base styles shared by all buttons
- `colorStyles` — one entry per `EColors` value, sets `bg`, `color`, `borderColor`, and the hover/focus outline color
- `hollowStyles` — one entry per `EColors` value, overrides `bg` and `color` for hollow mode
- `sizeStyles` — one entry per `ESizes` value, sets `fontSize`, padding, and `gap`
- `widthStyles` — one entry per `EWidth` value, sets `width`
- `loadingStyles` — overrides `_disabled` to show the loading bar animation

`hollow` is a plain conditional in `cx()`: if `props.hollow` is true, the matching `hollowStyles` entry is added after the base color class, which overrides the background and text color. There are no compound variants.

To add a new color, add an entry to `EColors` and `TColors` in `colors-and-sizes.ts`, then add matching entries to `colorStyles` and `hollowStyles` in `Button.tsx`. TypeScript will surface missing keys via the `Record<TColors, string>` type annotations.

<br />

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `colors` | `TColors` | `EColors.PRIMARY` | Button color variant |
| `sizes` | `TSizes` | `ESizes.MD` | Button size variant |
| `hollow` | `boolean` | `false` | When true, the background is transparent and the text color matches the border color |
| `width` | `EWidth` | `EWidth.Auto` | `Auto` sizes to content; `Full` sets `width: 100%`; `FitContent` sets `width: fit-content` |
| `disabled` | `boolean` | `false` | Disables the button |
| `isLoading` | `boolean` | `false` | When set alongside `disabled`, shows a loading indicator across the bottom of the button |
| `onClick` | `EventHandlerUnion<HTMLButtonElement, MouseEvent>` | — | Click handler; forwarded directly |
| `...rest` | `ComponentProps<"button">` | — | All other native button attributes, spread onto the DOM element |
