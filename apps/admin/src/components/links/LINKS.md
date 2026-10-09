# Links

---

## Example usage

```tsx
import { Link } from "@/components";

<Link href="/">Home</Link>
```

<br />

## Colors, Hollow & Widths

`linkColors`: For plain links, pass a `TLinkColors` object (fg/bd/ol — no background). For button-style links (`useBtnStyles`), pass a `TColors` object or use a preset from `EColors` via `btnColors`.

`btnHollow`: `true` | `false` (default). When this prop is true, the button's `bg` color will be transparent and the `fg` color will match the `bg` color. The `bd` and `ol` colors will be the same. Note that this prop is intended to be used with buttons that use the `EColors` enum, but it will also have the same effect on custom button colors.

`btnWidth`: `EWidth.Auto` (default), `EWidth.Full`, `EWidth.FitContent`

```tsx
import { Link, EColors, EWidth } from "@/components";

<Link href="/">Default link</Link>
<Link href="/" useBtnStyles btnColors={EColors.SECONDARY}>Secondary button link</Link>
<Link href="/" useBtnStyles btnHollow>Primary link with hollow button styles</Link>
<Link href="/" useBtnStyles btnWidth={EWidth.Full}>Full width button link</Link>
```

<br />

## Button Styles

Set `useBtnStyles` to `true` to apply button styling to the link. When using `useBtnStyles`, pass a `TColors` object (or `EColors` preset) for `btnColors` and a `TSizes` object (or `ESizes` preset) for `btnSizes`.

```tsx
<Link href="/" useBtnStyles>Click me</Link>
<Link href="/" useBtnStyles btnColors={EColors.SUCCESS}>Success Button Link</Link>
<Link href="/" useBtnStyles btnHollow>Hollow Button Link</Link>
```

<br />

## Colors & Sizes

See `COMPONENT_DOCS_HOME.md` for more details on the `btnColors` (`colors`) and `btnSizes` (`sizes`) props.

**Plain links** use `TLinkColors` (foreground, border, and outline only — no background):

```tsx
import { Link, type TLinkColors } from "@/components";

const linkColors: TLinkColors = {
  fg: "var(--tertiary-bg)",
  bd: "var(--tertiary-bg)",
  ol: "var(--tertiary-bg)",
};

<Link href="/" linkColors={linkColors}>Custom link</Link>
```

**Button-style links** use `TColors` (same type as `Button`) or an `EColors` preset:

```tsx
import { Link, EColors, type TColors } from "@/components";

const forestColors: TColors = {
  bg: "#2d6a4f",
  fg: "#d8f3dc",
  bd: "#74c69d",
  ol: "#74c69d",
};

<Link href="/" useBtnStyles btnColors={forestColors}>Custom button link</Link>
<Link href="/" useBtnStyles btnColors={EColors.DANGER}>Danger button link</Link>
```

Use a preset from `ESizes` or pass a custom `TSizes`/`TLinkSizes` object for sizes. `ESizes` presets satisfy both types.

```tsx
import { Link, ESizes, type TLinkSizes } from "@/components";

// Preset (ESizes values satisfy TLinkSizes)
<Link href="/" linkSizes={ESizes.LG}>Large link</Link>

// Custom TLinkSizes (fs and fw only — no padding for plain links)
const linkSizes: TLinkSizes = {
  fs: 6,
  fw: "bold",
};

<Link href="/" linkSizes={linkSizes}>Custom sizes</Link>
```

Custom sizes use numbers from the design system's `--size-*` scale (4 px increments per step).

<br />

## Click handler & native attributes

`onClick` and all standard `<a>` attributes (`href`, `target`, `rel`, `id`, `aria-*`, `data-*`, etc.) pass straight through as rest props.

```tsx
<Link href="/dashboard" id="dashboard-link">
  Dashboard
</Link>

<Link
  href="https://example.com"
  target="_blank"
  rel="noopener noreferrer"
>
  External Link
</Link>

<Link
  href="/profile"
  aria-label="View your profile"
  onClick={() => console.log("navigating")}
>
  Profile
</Link>
```

<br />

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `linkColors` | `TLinkColors` | Default colors set in `theme.css` | Plain links: fg/bd/ol color overrides |
| `linkSizes` | `TLinkSizes` | Default sizes set in `theme.css` | Plain links: fs/fw size overrides |
| `useBtnStyles` | `boolean` | `false` | Apply button styling to the link |
| `btnColors` | `TColors \| EColors` | Default colors set in `theme.css` | Button-style links: bg/fg/bd/ol color overrides or an `EColors` preset |
| `btnSizes` | `TSizes \| ESizes` | Default sizes set in `theme.css` | Button-style links: fs/fw/pv/ph size overrides or an `ESizes` preset |
| `btnHollow` | `boolean` | `false` | When this prop is true, the button's `bg` color will be transparent and the `fg` color will match the `bg` color. The `bd` and `ol` colors will be the same. Note that this prop is intended to be used with buttons that use the `EColors` enum, but it will also have the same effect on custom button colors. |
| `btnWidth` | `EWidth` | `EWidth.Auto` | `Auto` sizes to content; `Full` sets `width: 100%` |
| `onClick` | `EventHandlerUnion<HTMLAnchorElement, MouseEvent>` | — | Click handler; forwarded directly |
| `...rest` | `ComponentProps<"a">` | — | All other native anchor attributes, spread onto the DOM element |
