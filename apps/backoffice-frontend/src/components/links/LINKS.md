# Links

This folder has two components:

- `Link` is a text link with a dotted underline.
- `ButtonLink` is an `<a>` element that looks like a `Button`.

---

## Link

### Example usage

```tsx
import { Link } from "@/components";

<Link href="/">Home</Link>
```

<br />

### Variants

`variant` takes `"primary"`, `"secondary"`, or `"tertiary"`. It defaults to `"primary"`. The variant sets the text color, the underline color, and the focus outline color to that variant's fill color.

```tsx
<Link href="/">Primary (default)</Link>
<Link href="/" variant="secondary">Secondary</Link>
<Link href="/" variant="tertiary">Tertiary</Link>
```

<br />

### Hover and focus

The link has a 1px dotted underline, which is a bottom border. On hover and while the link is pressed, the underline turns transparent.

When the link has keyboard focus, it shows a 1px outline with a 3px offset and rounded corners. The outline has 0 width at other times.

<br />

### Style overrides

`Link` doesn't accept `class`. Pass a style object to `cssOverrides` instead. `css()` adds it last, so its values win over the built-in styles.

```tsx
<Link href="/" cssOverrides={{ fontWeight: "bold" }}>Home</Link>
```

<br />

### Click handler and native attributes

`onClick` and the standard `<a>` attributes (`href`, `target`, `rel`, `id`, `aria-*`, `data-*`, and so on) pass through to the `<a>` element.

```tsx
<Link href="/dashboard" id="dashboard-link">
  Dashboard
</Link>

<Link
  href="https://example.com"
  target="_blank"
  rel="noopener noreferrer"
>
  External link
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

### Adding a variant

The `variant` prop type is `keyof typeof linkStyles`, so a new key in `linkStyles` in `Link.tsx` becomes a valid variant.

```ts
const linkStyles = {
  // ...existing variants
  muted: {
    color: colors.mutedTextColor,
    borderBottomColor: colors.mutedTextColor,
    outlineColor: colors.mutedTextColor,
  },
} satisfies Record<string, StyleObject>;
```

<br />

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `variant` | `"primary" \| "secondary" \| "tertiary"` | `"primary"` | Text, underline, and outline color |
| `cssOverrides` | `StyleObject` | None | Styles that override the built-in styles |
| `...rest` | `Omit<ComponentProps<"a">, "class">` | None | Other `<a>` attributes, including `href` and `onClick` |

<br />

---

## ButtonLink

`ButtonLink` uses the same style objects as `Button`. It imports them from `src/components/buttons/Button.styles.ts`. It takes the same style props as `Button`, except `isLoading`. See `src/components/buttons/BUTTONS.md` for the variants, sizes, and widths.

Use `ButtonLink` when a click goes to another page. Use `Button` when a click runs an action.

### Example usage

```tsx
import { ButtonLink } from "@/components";

<ButtonLink href="/orders">View orders</ButtonLink>
<ButtonLink href="/orders" variant="secondary">Secondary</ButtonLink>
<ButtonLink href="/orders" hollow>Primary hollow</ButtonLink>
<ButtonLink href="/orders" size="lg" width="100%">Large, full width</ButtonLink>
```

<br />

### Style overrides

`ButtonLink` doesn't accept `class`. Pass a style object to `cssOverrides` instead. `css()` adds it last, so its values win over the built-in styles.

```tsx
<ButtonLink href="/orders" cssOverrides={{ marginTop: theme.sizes[4] }}>
  View orders
</ButtonLink>
```

<br />

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `variant` | `"primary" \| "secondary" \| "tertiary"` | `"primary"` | Color variant |
| `size` | `keyof typeof elementStyles.buttonSizes` | `"md"` | Font size and padding |
| `hollow` | `boolean` | `false` | Makes the background transparent and sets the text to the fill color |
| `width` | `"auto" \| "100%" \| "fit-content"` | None | Sets the link's width |
| `cssOverrides` | `StyleObject` | None | Styles that override the built-in styles |
| `...rest` | `Omit<ComponentProps<"a">, "class">` | None | Other `<a>` attributes, including `href` and `onClick` |
