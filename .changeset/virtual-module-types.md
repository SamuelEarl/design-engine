---
"@thega/design-engine": patch
---

The published types now include `virtual:design-engine`. In 0.1.0 an app's `tsc` failed on `import { classNames } from "virtual:design-engine"` with "Cannot find module 'virtual:design-engine'", because `dist/css.d.ts` didn't reference `dist/virtual-module.d.ts`. No change is needed in the app. If the app declared `virtual:design-engine` itself to work around this, remove that declaration: it now clashes with the package's.
