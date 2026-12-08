# Design Engine Audit

> Moved from backops-solidjs with the package (backops-solidjs#129). Issue numbers and paths below refer to backops-solidjs at that time. Fanny Pack UI (`packages/fanny-pack-ui`, the `fanny-pack` CLI) is the old name of the Design Engine Components, which the `dsngn` CLI now copies.

GitHub issue: [#17](https://github.com/SamuelEarl/design-engine/issues/17)

Compare Design Engine's CSS support with native CSS, StyleX and Panda CSS, and decide which missing features to add. Then decide how style objects express conditions (pseudo-classes, pseudo-elements, media queries and other at-rules) before more code depends on the current flat keys.

This is mostly a research effort. Its outputs are a findings table, an ADR for the condition syntax, and follow-up issues. The only code change it makes itself is the dynamic-value error links (see [Dynamic-value error messages](#dynamic-value-error-messages)).

Moving Design Engine and Fanny Pack UI into their own repository and npm package is a separate feature request: [Design Engine Repository](https://github.com/SamuelEarl/backops-solidjs/blob/main/docs/feature-requests/design-engine-repo/FEATURE_REQUEST.md).

## Background

The checkbox work found two limits in Design Engine:

1. **No `prefers-reduced-motion` support.** `@` keys only map to the `min-width` breakpoints in `theme.mediaQueries` (`buildMediaQueryMap` in `packages/design-engine/src/engine.ts`). The checkbox dropped its checkmark animation until we added a global reduced-motion rule to `preflight.css`. That rule sets transition and animation durations to `0.01ms !important` for everything, so it covers this case. A component still can't write its own reduced-motion styles.
2. **No pseudo-element inside a pseudo-class.** The checkbox drew its checkmark with two sibling SVGs until we added the `CompoundPseudo` type in `packages/design-engine/src/types.ts`. It allows a pseudo-class or functional pseudo-class followed by a pseudo-element, such as `":checked::before"` and `":not(:disabled)::after"`. The engine already appended keys to selectors as written, so only the type changed.

Both fixes work, but they were made one at a time. `packages/design-engine/TODOS.md` already asks the bigger questions. One note asks how complete the CSS support is and which selectors and at-rules are missing. Another asks for an audit against Panda and StyleX.

### Limits of the compound pseudo key

- `CompoundPseudo` is a template literal type over every csstype pseudo-class and pseudo-element. That adds about 3,000 keys to the `StyleObject` union. Editor autocomplete and type checks may slow down as more key types are added.
- It allows exactly one pseudo-class before one pseudo-element. `":hover:not(:disabled)"`, `":hover:focus-visible"` and `":hover:not(:disabled)::before"` fail the type check.
- Two compound keys that set the same property compete by stylesheet order. The README says to add the winning key to `pseudoSelectors` in `mappings.ts`. That list grows with each new pair.
- Compound keys are already used in more than one place: `":checked::before"` appears in `Checkbox.tsx` and `RadioButton.tsx` (the master copies in `packages/fanny-pack-ui` and the copies in `apps/backoffice-frontend`) and in `apps/backoffice-frontend/src/design-engine/types.test-d.ts`.

## Goals

1. **Know what's missing.** One table that shows which CSS features Design Engine supports, partly supports or lacks, next to native CSS, StyleX and Panda CSS.
2. **Pick one condition syntax** before adding more conditions.
3. **Turn gaps into planned work.** Each feature worth adding gets its own issue, instead of one-off fixes as components need them.
4. **Better errors for dynamic values.** A dynamic-value error tells the developer how to fix it.

## Principles

- **Native CSS first.** Design Engine should have a low learning curve. Keys stay valid CSS selector and at-rule syntax. Add a StyleX- or Panda-only API only when native CSS can't express the case. For example, for ancestor and sibling conditions (Panda's `group` and `peer`, StyleX's `stylex.when`), prefer a native selector such as `":where(label:hover *)"`.
- **Record versions.** StyleX and Panda change often. The findings table records the StyleX and Panda versions it checked.
- **Global CSS is a valid answer.** If `css/preflight.css` or `styles/base.ts` already covers a gap (like the reduced-motion rule), the engine doesn't need to add it.
- **Flag what doesn't fit atomic classes.** `@scope` and `@starting-style` may need rules that don't map to one property and one value. Flag these instead of forcing them in.

## What to audit

Build a table with one row per feature and four columns: native CSS, StyleX, Panda CSS and Design Engine. Mark each Design Engine cell as supported, partly supported or missing. Check these first:

- [ ] Media queries other than `min-width` breakpoints: `prefers-reduced-motion`, `prefers-color-scheme`, `hover` and `pointer` (see #7), `print`, and range syntax such as `(400px <= width <= 700px)`
- [ ] `@container` queries
- [ ] `@supports`
- [ ] `@starting-style`
- [ ] `@scope`
- [ ] `@property`
- [ ] Keyframes defined next to a component. Keyframes only live in the theme today.
- [ ] Pseudo-states inside breakpoints, such as `:hover` styles that apply only at `@md`
- [ ] Chained pseudo-classes, such as `":hover:not(:disabled)"`
- [ ] Ancestor and sibling conditions, like Panda's `group` and `peer` or StyleX's `stylex.when`. Today the checkbox writes `":where(label:hover *)"`.
- [ ] Custom property keys, such as `"--size": sizes[4]`
- [ ] Fallback values as arrays, such as `display: ["-webkit-box", "flex"]`. The engine throws on arrays today.
- [ ] `!important`. The validator rejects it today.
- [ ] Recipes and variants (see backops-solidjs#20)
- [ ] Theme APIs like StyleX's `defineVars` and `createTheme`
- [ ] Dynamic values (see backops-solidjs#24)

Also read `packages/design-engine/README.md` and `packages/design-engine/TODOS.md` for other gaps and add them to the table. This list doesn't repeat them.

Each missing feature gets a verdict: **add**, **skip** or **handle in global CSS**, with a reason.

## Condition syntax decision

Pick one way to write conditions before adding more of them. Compare three options.

**A. Flat string keys.** Keep today's approach and widen the types. Add chained pseudo-classes and more `@` keys as new template literal types.

```ts
css({
  ":hover:not(:disabled)": { boxShadow: shadows.surface },
  ":checked::before": { transform: "scale(1)" },
});
```

**B. Nested condition objects**, like Panda and StyleX. Each level adds one condition, and the engine joins them into one selector.

```ts
css({
  ":hover": { ":not(:disabled)": { boxShadow: shadows.surface } },
  ":checked": { "::before": { transform: "scale(1)" } },
  "@md": { ":hover": { color: colors.primaryFillColor } },
});
```

**C. Native CSS nesting with `&`.** The same syntax as CSS nesting, and the same syntax `BaseStyle` already accepts for base styles (`types.ts`). Atomic styles and base styles would share one syntax.

```ts
css({
  "&:hover:not(:disabled)": { boxShadow: shadows.surface },
  "&:checked::before": { transform: "scale(1)" },
  "@md": { "&:hover": { color: colors.primaryFillColor } },
});
```

Options B and C keep the key union small, allow any chain, and cover pseudo-states inside breakpoints. They change how `mergeStyles` in `css.ts` merges and drops covered longhands, how class names are built, and how `sortRules` in `engine.ts` orders rules.

Compare the options on:

- **Type-check cost**, measured, not guessed. Run `tsc --noEmit --extendedDiagnostics` on `apps/backoffice-frontend` and record instantiations, types and check time for each option. This also checks the "about 3,000 keys" estimate.
- **Editor autocomplete**: whether keys and values still autocomplete.
- **Class name length** for chained conditions.
- **Merge rules**: how `mergeStyles` resolves the same property set under different conditions, and how shorthand and longhand conflicts work.
- **Rule order**: how `sortRules` orders plain, pseudo-state, breakpoint and nested rules.
- **Readability** and how close each one is to native CSS.

The decision goes in an ADR in `docs/adr/`.

## Dynamic-value error messages

This is a requirement of this feature request, not a follow-up.

The fix options are already documented in the "Dynamic values" section of `packages/design-engine/README.md` (Fix A, Fix B, why there's no `staticCss` list, the dev check). The errors don't lead there reliably:

- The scanner's build errors (`src/scanner.ts`, collected in `src/vite-plugin.ts`) give a one-line `Fix:` hint but no pointer to the docs.
- The dev check in `src/css.ts` says `See "Dynamic values" in the @thega/design-engine README.` as plain text, not a link.

Requirements:

- Every dynamic-value error, at build time and in the dev check, includes a link to the matching part of the "Dynamic values" docs, not only a section name. The link has to keep working after the package moves to its own repository (see [Design Engine Repository](https://github.com/SamuelEarl/backops-solidjs/blob/main/docs/feature-requests/design-engine-repo/FEATURE_REQUEST.md)).
- The docs section mentions backops-solidjs#24 for the planned dynamic style helper.
- Tests check that each dynamic-value error includes the link.

## Testing in real apps

Each follow-up issue marked **add** includes:

- unit tests in `packages/design-engine/src/`,
- a case in `pnpm test:pack` (`packages/design-engine/scripts/test-pack.mjs`), which checks the installed package, and
- a demo in a real app: the playground described in [Design Engine Repository](https://github.com/SamuelEarl/backops-solidjs/blob/main/docs/feature-requests/design-engine-repo/FEATURE_REQUEST.md) once it exists, and the Fanny Pack UI playground (`pnpm --filter @thega/fanny-pack-ui dev`, port 4200) until then.

## Deliverables

1. **Findings table** in `docs/feature-requests/design-engine-audit/FINDINGS.md`:

   | Feature | Native CSS | StyleX (vX) | Panda CSS (vX) | Design Engine | Verdict | Follow-up |
   |---|---|---|---|---|---|---|
   | e.g. `@container` queries | … | … | … | Missing | Add / Skip / Global CSS | #issue |

2. **ADR** in `docs/adr/` with the condition syntax decision and its trade-offs.
3. **Follow-up GitHub issues** in the Backlog, one per feature marked **add**. Each one names the API, the rule order and the tests.
4. **Migration issue** for the existing compound keys (`Checkbox.tsx`, `RadioButton.tsx`, `types.test-d.ts`, in the master copies and the app copies) if the decision is option B or C.
5. **Dynamic-value error links** in the scanner and dev-check errors, with tests.

When a follow-up changes anything under `packages/design-engine/templates/`, add a comment on #18 saying what changed.

## Acceptance criteria

- [ ] A feature table compares native CSS, StyleX, Panda CSS and Design Engine, with the StyleX and Panda versions recorded
- [ ] The table includes every item in the audit list above, plus gaps found in `README.md` and `TODOS.md`
- [ ] Each missing feature is marked add, skip or handle in global CSS, with a reason
- [ ] An ADR says whether conditions use flat keys, nested objects or `&` nesting, with the trade-offs and the measured type-check numbers
- [ ] If the decision is nested objects or `&` nesting, an issue covers moving the existing compound keys
- [ ] Each feature marked add has its own issue in the Backlog
- [ ] Every dynamic-value error links to the documentation of the fix options, and tests check it
- [ ] The `TODOS.md` audit notes link to this feature request or are removed

## Pros

- It replaces one-off fixes with a planned list. The checkbox needed two engine changes, and the next component may need others.
- It settles the condition syntax before more code depends on the flat keys.
- It answers the two open audit questions in `TODOS.md`.
- The table shows which gaps native CSS already covers in `css/preflight.css` or `styles/base.ts`, so the engine doesn't need to add them.

## Cons

- **The audit takes time and adds few features by itself.** Most of the value comes from the follow-up issues.
- **Moving to nested objects or `&` nesting is a breaking change.** Every style object with a compound key would need to change. Today that's the checkbox and the radio button, so the cost is lowest now.
- **StyleX and Panda change often.** The table will go out of date. That's why it records the versions it checked.
- **Some features may not fit atomic classes.** `@scope` and `@starting-style` may need rules that don't map to one property and one value.

## Alternatives considered

- **Add features as components need them.** That's the current approach. It works, but each fix adds keys without a plan, and the type union keeps growing.
- **Switch to StyleX or Panda.** #3 covers the StyleX build-time compile. A full switch would drop the parts of Design Engine the app relies on, such as `cssOverrides` and application-order merges. Out of scope here, but the audit gives #3 better input.
- **Write the missing cases in global CSS.** This works for app-wide rules like the reduced-motion rule. It doesn't work for component styles, because they would leave the atomic system.

## Related

- [Design Engine Repository](https://github.com/SamuelEarl/backops-solidjs/blob/main/docs/feature-requests/design-engine-repo/FEATURE_REQUEST.md) (own repo, one npm package with Fanny Pack UI, playground app)
- backops-solidjs#17 (Design Engine PRD)
- backops-solidjs#20 (variant recipes)
- #1 (ESLint rules)
- backops-solidjs#24 (StyleX-style dynamic style helper)
- #3 (StyleX build-time compile)
- #7 (wrap hover styles in `@media (hover: hover)`)
- #18 (publishing)
