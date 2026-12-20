# Theme Picker

`ThemePicker` is an icon button that opens a menu with Light, Dark and System. The choice is saved, and it applies to the whole page.

---

## Example usage

The picker takes no props. Put it anywhere in the app, such as the nav:

```tsx
import { ThemePicker } from "@/components";

<ThemePicker />
```

Then add the pre-paint script to the document, as the next section shows. Without it, a reload ignores the saved choice until the user picks one again.

<br />

## The pre-paint script

`prePaintScript` is a small script, as a string, that reads the saved choice and sets it on `<html>`. Inline it in the `<head>`, so it runs before the browser paints and the page never flashes the wrong theme:

```tsx
// src/Document.tsx
import type { ParentProps } from "solid-js";
import { HydrationScript } from "@solidjs/web";
import { prePaintScript } from "@/components/theme-picker/theme-pre-paint";

export default function Document(props: ParentProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script innerHTML={prePaintScript} />
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
```

Import it from its own file. The barrel that `dsngn copy` writes re-exports only the `.tsx` files, so `@/components` doesn't have it.

If the app sends a Content Security Policy that blocks inline scripts, allow this one with a nonce or a hash.

<br />

## How a choice applies

| Choice | `data-theme` on `<html>` | Mode |
|--------|--------------------------|------|
| Light | `"light"` | Light |
| Dark | `"dark"` | Dark |
| System | Not set | Follows the OS setting, and changes with it |

The Design Engine's generated CSS does the rest: it has the theme's dark colors under `[data-theme="dark"]` and under `@media (prefers-color-scheme: dark)`.

The choice is saved in `localStorage` under the key `theme`. A missing or unknown value counts as System. When the browser blocks `localStorage`, a choice still applies until the page reloads.

When the user changes the theme in one tab, the site's other open tabs change too.

<br />

## Server rendering

The server can't know the saved choice or the OS setting, so the picker first renders as System, on the server and in the browser. Once it settles in the browser, it shows the saved choice. The pre-paint script has already set the page's colors by then, so only the picker's icon changes.

<br />

## Keyboard and screen readers

The picker follows the [WAI-ARIA menu button pattern](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/). Its accessible name gives the current choice, such as "Theme: Dark", or "Theme: System (light)" with the mode the OS asks for.

| Key | Effect in the open menu |
|-----|-------------------------|
| Arrow Down, Arrow Up | Moves to the next or previous item, and wraps at the ends |
| Home, End | Moves to the first or last item |
| Enter, Space | Chooses the item, closes the menu and returns focus to the button |
| Escape | Closes the menu and returns focus to the button |
| Tab | Closes the menu |

Opening the menu focuses the current choice. A click outside the menu closes it.

<br />

## Menu position

The menu opens above the button, with their right edges lined up, so it needs room above and to the left. To open it below instead, change `bottom: "120%"` to `top: "120%"` in the menu's styles in `ThemePicker.tsx`. To line up the left edges, change `right: "0"` to `left: "0"`.

<br />

## Building your own control

`createThemePreference` holds the picker's state, so another control can use it. Call it in a component body:

```tsx
import { createThemePreference } from "@/components/theme-picker/theme-preference";

const { choice, setChoice, systemMode } = createThemePreference();
```

| Name | Type | Description |
|------|------|-------------|
| `choice` | `Accessor<"light" \| "dark" \| "system">` | The saved choice |
| `setChoice` | `(choice: ThemeChoice) => void` | Saves the choice and applies it. Call it from an event handler |
| `systemMode` | `Accessor<"light" \| "dark">` | The mode the OS asks for |

Each call has its own `choice` signal, so use one theme control per page: two on the same page don't follow each other.

<br />

## Files

| File | Holds |
|------|-------|
| `ThemePicker.tsx` | The button and its menu |
| `theme-preference.ts` | `createThemePreference` |
| `theme-pre-paint.ts` | `prePaintScript`, the `localStorage` key and the functions that read and apply the choice |

`prePaintScript` inlines the source of `readThemeChoice` and `applyThemeChoice`. If you edit them, keep them self-contained, with no imports or outer names.
