---
"@thega/design-engine": patch
---

Add `ThemePicker`, a Design Engine Component that switches the app between Light, Dark and System. It is an icon button with a menu. It saves the choice in `localStorage` and sets `data-theme` on `<html>`, which the generated CSS already reads.

To add it to an app:

```sh
pnpm exec dsngn copy theme-picker
```

It needs `solid-icons`. `dsngn copy` warns when the app doesn't have it.

Render it anywhere:

```tsx
import { ThemePicker } from "@/components";

<ThemePicker />
```

Then inline the pre-paint script in the document's `<head>`, so a reload applies the saved choice before the first paint:

```tsx
import { prePaintScript } from "@/components/theme-picker/theme-pre-paint";

<script innerHTML={prePaintScript} />
```

See `theme-picker/THEME_PICKER.md`, which is copied with the component.
