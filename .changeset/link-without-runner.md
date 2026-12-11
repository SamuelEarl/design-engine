---
"@thega/design-engine": patch
---

An app linked to a local clone of design-engine now runs with Vite's default config loader, so it no longer needs the deprecated `--configLoader runner` flag. Linking needs Node 22.18 or later, which runs the clone's TypeScript source directly. The published JavaScript is unchanged; its type files now import `.ts` names, which TypeScript resolves the same way.
