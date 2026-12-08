Session Date: 20 Nov 2026

# Design Engine Audit: Requirements Clarification Summary

> Moved from backops-solidjs with the package (backops-solidjs#129). Issue numbers and paths below refer to backops-solidjs at that time. Fanny Pack UI (`packages/fanny-pack-ui`, the `fanny-pack` CLI) is the old name of the Design Engine Components, which the `dsngn` CLI now copies.

GitHub issue: [#17](https://github.com/SamuelEarl/design-engine/issues/17). Source feature request: [FEATURE_REQUEST.md](./FEATURE_REQUEST.md).

This file is the input to `/requirements-to-prd`. Where a decision below differs from `FEATURE_REQUEST.md`, the decision here wins.

## Goal

The session ran `/requirements-clarification` on the Design Engine audit feature request. It settled four things before any audit work starts:

- how style objects express conditions (the condition syntax),
- how at-rules are named in the theme,
- how the dynamic-value errors link to the docs,
- how the audit and its follow-up work are split into issues.

## Decisions

### Condition syntax

1. **Use native CSS nesting with `&` (option C), at any depth.** Flat and nested forms are both allowed and mean the same thing. Prototype from the user:

   ```ts
   // nested
   css({
     "&:hover": { "&:not(:disabled)": { boxShadow: shadows.surface } },
     "&:checked": { "&::before": { transform: "scale(1)" } },
     "@md": { "&:hover": { color: colors.primaryFillColor } },
   });
   // flat: same meaning
   css({
     "&:hover:not(:disabled)": { boxShadow: shadows.surface },
     "&:checked::before": { transform: "scale(1)" },
     "@md": { "&:hover": { color: colors.primaryFillColor } },
   });
   ```

   - `&` can sit anywhere, as in CSS: `"& [id]"`, `"& > li"`, `"label:hover &"`. Ancestor and sibling conditions need no Panda- or StyleX-style API (no `group`, `peer` or `stylex.when`).
   - Nesting a condition inside a pseudo-element (`"&::before": { "&:hover": … }`) matches nothing in native CSS, so the engine rejects it with an error.
   - Rejected: **A (flat keys)**, because every new chain widens the type union, and **B (nested objects without `&`)**, because it isn't native CSS. The user first leaned toward B, then made clear they want native CSS nesting written as TS objects, in either flat or nested form, with a small key union.
2. **Base styles keep `&` nesting**, so atomic styles and base styles share one syntax. `templates/styles/base.ts` needs no syntax migration. This replaces an earlier answer to move base styles to B.
3. **Bare `:` and `::` keys (no `&`) are an error**, in the types and in the build. The message says: write `"&:hover"`, or `"& :hover"` for a descendant. Native CSS reads a key with no `&` as a descendant, so keeping today's meaning would silently differ from native CSS.
4. **Key typing is a judgment call, recorded in the ADR.**
   - The two options:
     - (1) the small pattern `` `${string}&${string}` `` plus alias keys, with a build-time check for unknown pseudos;
     - (2) the same pattern plus generated csstype pseudo keys (`"&:hover"`, …) for autocomplete.
   - Record absolute `tsc --noEmit --extendedDiagnostics` numbers on `apps/backoffice-frontend`: instantiations, types and check time, as the median of 3 runs.
   - Also record a rough tsserver completion-latency check in a style file.
   - There is no fixed threshold. Fixed percentage thresholds were proposed and dropped as arbitrary.
5. **Merge resolves selectors first.**
   - `mergeStyles` (`packages/design-engine/src/css.ts`) resolves every key path to its full selector inside its at-rules.
   - It then merges per resolved selector, at-rules and property.
   - Flat and nested forms override each other, the last argument wins, and both forms produce the same class name.
6. **Rule order for chains is decided in the ADR.** Candidates:
   - (a) Keep `pseudoSelectors` (`src/mappings.ts`). A chain ranks by its highest listed pseudo, then by its number of conditions.
   - (b) Rank by computed specificity only.

   Either way:
   - At-rule rules stay after the plain and pseudo groups.
   - The ADR also covers how nested and stacked alias rules sort.
   - The README's "add the winning key to `pseudoSelectors`" advice becomes "write the chain".
7. **Class names stay readable, with no hashing.**
   - Format: the alias, then the resolved selector with an `&` marker and whitespace collapsed to dashes, e.g. `md__hover-not(disabled)__color_…`.
   - The nesting issue decides the exact escaping.
   - The existing build error for two conditions that produce the same class stays.
   - The ADR records sample lengths.
8. **At-rules nest as in native CSS.**
   - An alias can sit inside an `&` key. `"&:hover": { "@md": … }` resolves to the same class as `"@md": { "&:hover": … }`.
   - An alias can also sit inside another alias. `"@md": { "@reducedMotion": … }` emits nested at-rules.
   - The nesting issue decides whether swapped alias order resolves to one class.

### At-rule aliases

9. **`theme.mediaQueries` is replaced by `atRuleAliases`**, which maps each alias to a full at-rule string.
   - The user's current prototype is already in the working tree, uncommitted. It adds `atRuleAliases` next to `mediaQueries` in `packages/design-engine/templates/styles/theme.ts`, with a TODO to remove `mediaQueries`:

     ```ts
     export const atRuleAliases = {
       // Breakpoints
       "@sm": "@media (width >= 640px)",
       "@md": "@media (width >= 768px)",
       "@lg": "@media (width >= 1024px)",
       "@xl": "@media (width >= 1280px)",
       "@xxl": "@media (width >= 1536px)",
       // Reduced Motion
       "@reducedMotion": "@media (prefers-reduced-motion: reduce)",
       // Containers
       "@containerSm": "@container (width >= 400px)",
       // Supports
       "@supportGrid": "@supports (display: grid)",
     };
     ```

   - Rules sort in `atRuleAliases` order.
   - The narrow-to-wide, same-unit check applies only to width aliases. It lives in `validator.ts` `checkMediaQueryOrder` and `builder.ts` `mediaQueryDeclarations`. See open question 1.
   - What the change touches:
     - `types.ts`: `Breakpoint<Theme>`.
     - `engine.ts`: `buildMediaQueryMap` and `buildConditionOrder`, which stop wrapping values in `min-width`.
     - `apps/backoffice-frontend/src/App.tsx:34` `matchMedia`, which strips the `@media ` prefix.
     - `templates/styles/theme.ts`. This is a template change, so comment on #18.
     - The app and Fanny Pack UI theme copies.
     - Test fixtures in `builder.test.ts`, `vite-plugin.config.test.ts` and `scripts/test-pack.mjs`.
     - Docs: `packages/design-engine/README.md` (around lines 210 and 631), `COMPONENT_LIBRARY.md` and the Fanny Pack UI README.
10. **Style objects accept only `atRuleAliases` keys, never raw at-rules.** Every condition is named in one place, rule order comes from alias order, and the key union stays small.

### Dynamic-value error links

11. **Links point at the npm package page**, e.g. `https://www.npmjs.com/package/@thega/design-engine#fix-a-uses-a-css-variable-set-in-style`.
    - The link is tied to the package name, so it survives the move to a separate repository.
    - It's dead until #18 publishes the package, so each error also names its README section in plain text.
    - Rejected alternatives: a GitHub URL to the current repository, which breaks on the move, and a section name with no link, which the feature request rules out.
12. **All five errors get their own anchor:**

    | Error | Anchor |
    |---|---|
    | Runtime value (`src/scanner.ts`, around line 314) | `#dynamic-values` |
    | Computed key (`src/scanner.ts`, around line 275) | `#fix-b-uses-a-lookup-object` |
    | Runtime whole style (`src/scanner.ts`, around line 336) | A new "Dynamic values" subsection on whole styles and `cssOverrides` |
    | Non-`theme` import from `theme.ts` (`src/scanner.ts`, around line 211) | `#light-and-dark-mode` |
    | Dev check (`src/css.ts`) | `#the-dev-check` |

    - Tests: one per error asserting its exact URL, plus one asserting that each anchor matches a README heading slug.
    - The "Dynamic values" section mentions backops-solidjs#24.

### Audit method and table

13. **Docs first, build only when unclear.**
    - Read `https://stylexjs.com/llms-full.txt` and `https://panda-css.com/llms.txt`.
    - Record each library's latest npm version on the audit date.
    - Cite a doc section in every StyleX and Panda cell.
    - Design Engine cells cite `file:line`.
    - Run small scratchpad builds only for cells the docs leave unclear.
14. **The Native CSS column holds the syntax plus its Baseline status** (Widely, Newly or Limited, from MDN or web.dev on the audit date). The status feeds the verdict.
15. **Rows already settled:**
    - Covered by aliases: reduced-motion, color-scheme, hover/pointer, print, range syntax, `@container`, `@supports`.
    - Covered by nesting: pseudo-states inside breakpoints, chained pseudos, ancestor and sibling conditions.
    - The audit still writes these rows with all four columns. Their verdicts are already known.
    - Candidate adds, with the verdict left to the audit:
      - `@starting-style` (check whether an alias is enough)
      - `@scope`
      - `@property`
      - keyframes defined next to a component
      - custom property keys
      - array fallbacks
      - `!important`
      - `defineVars` / `createTheme`
      - gaps from the README and TODOS, such as `boxShadow` value-order class names
16. **Existing issues are linked, not duplicated.**
    - backops-solidjs#20 (recipes), backops-solidjs#24 (dynamic helper) and #7 (hover wrapping) each get a comment with the findings.
    - The #7 comment notes that an `"@hoverable": "@media (hover: hover)"` alias already lets a component opt in by hand, so #7 only decides automatic wrapping.

### Scope, issues and process

17. **Everything is in scope for the #17 PRD**, including the implementation. This replaces the feature request's "mostly research" and "follow-up issues in the Backlog" framing.
    - The research itself happens when `/implement` runs on the audit issues. It doesn't happen in `/requirements-to-prd` or `/prd-to-issues`.
    - All issues are `category:feature`.
    - Issues, in order:

    1. **The audit, split by row group**, so each part can go deep and be reviewed on its own. The user asked for this split after pointing out that one audit issue was too shallow. Rejected alternatives: splitting by deliverable, which leaves the table issue too large, and splitting by library, where no row can get a verdict until every column is done.
       - **1a. At-rule rows:**
         - media features (reduced-motion, color-scheme, hover/pointer, print, range syntax)
         - `@container`, `@supports`, `@starting-style`, `@scope`, `@property`
         - keyframes defined next to a component
       - **1b. Selector and condition rows:**
         - chained pseudos
         - pseudo-states inside breakpoints
         - ancestor and sibling conditions (`group`, `peer`, `stylex.when`)
         - nesting
       - **1c. Value, theme and API rows:**
         - custom property keys, array fallbacks, `!important`
         - `defineVars` / `createTheme`
         - recipes (backops-solidjs#20) and dynamic values (backops-solidjs#24)
         - the gaps from the README and TODOS
         - also the comments on backops-solidjs#20, backops-solidjs#24 and #7, and the TODOS.md cleanup (decision 20)
       - **1d. Key-typing measurement spike:**
         - prototype both typing options (decision 4)
         - record the `tsc --extendedDiagnostics` numbers (median of 3) and the tsserver completion latency
         - record sample class-name lengths
       - **1e. ADR** `docs/adr/0005-…` (decision 21):
         - It's blocked by 1b and 1d, and reads 1a for alias nesting.
         - It ends in `status:in-review` as the verdict checkpoint (decision 18).
       - **1f. Dynamic-value error links and their tests** (decisions 11–12). It doesn't depend on the other audit issues.

       1a–1c all write their rows into the shared `docs/feature-requests/design-engine-audit/FINDINGS.md`.

       **A row is done when it has:**
       - Native CSS: the syntax and its Baseline status.
       - StyleX and Panda: each cell cites a doc section and includes a code example from the docs.
       - Design Engine: the cell cites `file:line`, with a scratchpad build when the docs leave the behavior unclear.
       - A verdict (add, skip or handle in global CSS) with a reason.
       - For each **add**: a sketch of the Design Engine API and where its rules sort. The add issue starts from this sketch.
       - A flag when the feature doesn't fit one-property atomic classes (e.g. `@scope`, `@starting-style`).

       No working prototypes are built before the checkpoint.
    2. **`atRuleAliases` replaces `mediaQueries`** (decisions 9–10). It doesn't depend on the ADR.
    3. **The `&` nesting engine change plus the migration of every existing key, in one issue** so the build never breaks.
       - Scope: about 110 bare pseudo keys in about 25 files, across the master copies, the app copies and the templates.
       - Files include `Button.styles`, `elements.styles` (a template, so comment on #18), `Modal`, `Checkbox`, `RadioButton`, `Link`, `Table`, `ThemeToggle`, `routes/products/index.tsx` and `types.test-d.ts`.
       - It's mostly a mechanical `":x"` → `"&:x"` change, and the `CompoundPseudo` type goes away.
       - This replaces the feature request's migration issue, which covered only the compound keys.
    4. **One issue per add verdict**, created only after the checkpoint. Each depends on issue 3 when it uses conditions.
18. **Verdict checkpoint.** The ADR issue (1e) ends in `status:in-review` once 1a–1d are done. The user approves or changes the verdicts and the ADR. Only then are the add issues created.
19. **The testing rule applies to every issue:**
    - unit tests in `packages/design-engine/src/`,
    - a `pnpm test:pack` case: the fixture theme moves to `atRuleAliases` and gains a nested `&` key,
    - a Fanny Pack UI playground demo (`pnpm --filter @thega/fanny-pack-ui dev`, port 4200), e.g. a checkbox with `"&:hover:not(:disabled)"`, a nested `"&:checked"` → `"&::before"`, and `"@reducedMotion"`.
20. **TODOS.md:** remove both audit notes from `packages/design-engine/TODOS.md` and replace them with "Audit: see `docs/feature-requests/design-engine-audit/FINDINGS.md`".
21. **The ADR** goes in `docs/adr/0005-<NAME>.md`, with an uppercase name to match the repo's existing ADRs 0001–0004. It covers:
    - option C
    - the base-style syntax
    - the bare-key error
    - key typing, with the measurements
    - merge resolution
    - rule order
    - the class-name format, with sample lengths
    - `atRuleAliases`

## Current state

- No code was changed in this session. The only output is this file. The session ran mostly in plan mode, and its working notes are in `/home/agent/.claude/plans/docs-feature-requests-design-engine-aud-nested-hammock.md`. Everything in those notes is included above.
- The user's own uncommitted change to `packages/design-engine/templates/styles/theme.ts` adds an `atRuleAliases` prototype next to `mediaQueries`. It isn't wired into the engine yet, and `theme.atRuleAliases` is unused. Issue 2 makes it real and removes `mediaQueries`. Because it's a template change, it needs a comment on #18 when that issue lands.
- No ADR, `FINDINGS.md` or GitHub issue exists yet. #17 is still `category:enhancement` + `status:needs-triage`.
- `CONTEXT.md` needed no new terms. Every term here is an implementation detail.
- **Layer and stubs:** the project's UI → API → DB layering doesn't apply to this feature. It's a build-time styling library. Its seams are the `css()` output and the generated `generated.css`, tested by unit tests, `pnpm test:pack` and the Fanny Pack UI playground. There are no stubs.

## Open questions

1. **Width order check and range syntax.** Decision 9 says the narrow-to-wide check applies to `min-width` aliases. The user's latest prototype uses range syntax (`width >= 640px`) instead. Recommended: the check recognizes both `min-width: X` and `width >= X`, and skips every other alias. Confirm this in issue 2.
2. **Rule order for chains** (decision 6) and **key typing** (decision 4) are decided in the ADR (1e), from 1b's and 1d's results.
3. **Class-name escaping** and **whether swapped alias order produces one class** (decisions 7–8) are decided in issue 3.
4. **Verdicts for the candidate adds** (decision 15) come from 1a–1c and are approved at the checkpoint.

## Next steps

1. Run `/requirements-to-prd` with this file as input. The PRD becomes the #17 PRD.
   - Warning: the default UI → API → DB slicing doesn't fit. Slice by the issues in decision 17 instead.
2. Run `/prd-to-issues` to create issues 1a–1f, 2 and 3, all `category:feature`, with the blocking order from decision 17. Don't create add issues yet.
3. Run `/implement` on 1a, 1b, 1c and 1d. This is the actual audit. 1f and 2 can run at any time.
4. When 1e is in `status:in-review`, the user reviews the verdicts and the ADR. Then create the add issues.

Note for the skills: some look for `docs/agents/issue-tracker.md`, but the repo's file is `docs/agents/ISSUE-TRACKER.md`. Labels and board columns are in `docs/agents/KANBAN_BOARD.md`. If a skill says the file is missing, point it at these files instead of re-running setup.

Project rules that apply to every step:
- Ask before changing code files.
- Never commit.
- Read the StyleX, Panda and Vite `llms.txt` docs before answering questions about them. If a docs site is blocked, ask for network approval instead of falling back to `node_modules`.
- No changesets.
- Comment on #18 for template changes.
- New Markdown files use UPPERCASE names.

## Suggested skills

- `/requirements-to-prd` → `/prd-to-issues` → `/implement` (per issue) → `/qa`
- `/tdd` for issues 1f, 2 and 3
- `/code-review` before each issue moves to review

## References

- Feature request: [FEATURE_REQUEST.md](./FEATURE_REQUEST.md) (#17)
- Related feature request: [Design Engine Repository](https://github.com/SamuelEarl/backops-solidjs/blob/main/docs/feature-requests/design-engine-repo/FEATURE_REQUEST.md)
- Related issues: backops-solidjs#17 (Design Engine PRD), backops-solidjs#20, #1, backops-solidjs#24, #3, #7, #18
- Session notes: `/home/agent/.claude/plans/docs-feature-requests-design-engine-aud-nested-hammock.md`
- Code: `packages/design-engine/src/` (`types.ts`, `css.ts`, `engine.ts`, `mappings.ts`, `scanner.ts`, `validator.ts`, `builder.ts`), `packages/design-engine/README.md`, `packages/design-engine/TODOS.md`
- Existing ADRs: `docs/adr/0001`–`0004`
