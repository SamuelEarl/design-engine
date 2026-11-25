# Design Engine conditions, key typing, rule order and at-rule aliases

## Status

proposed (verdict checkpoint, #117). Every decision below is a draft with a recommendation. The maintainer approves or changes each one, and the status becomes `accepted` once they have.

## Context and decision

The Design Engine (`packages/design-engine`) writes one atomic class per property and condition. Its condition keys were bare (`":hover"`, `":checked::before"`) and one level deep, and its breakpoints were plain widths in `theme.mediaQueries`. PRD #110 plans three changes: `atRuleAliases` in place of `mediaQueries` (#116, done), native `&` nesting (#118), and one issue per approved "add" from an audit against native CSS, StyleX and Panda CSS.

The evidence is in [`FINDINGS.md`](../feature-requests/design-engine-audit/FINDINGS.md):

- **At-rules** (#111, plus the two rows #117 added or reworked: `@starting-style`, and Nested and stacked at-rules).
- **Selectors and conditions** (#112), with "Ordering notes for the ADR".
- **Values, theme and API** (#113).
- **Key-typing measurements** (#114).
- **Alias nesting notes for the ADR**, with open questions 1–6.

"FINDINGS" below means that file, and "build N" means its scratchpad build N.

Each section gives the decision, the options, the evidence and a **recommendation**. Sections 1–3, 5 and 8 restate what PRD #110 already decided, so the maintainer confirms them; §2 (Q4), §3 (the pseudo-element narrowing) and §8 (Q6) also each carry one open choice. Sections 4, 6, 7, 9 and 10 are open choices.

### 1. Condition syntax

**Decision (from #110):** conditions are native CSS nesting with `&`, at any depth. The flat form (`"&:hover:not(:disabled)"`) and the nested form (`"&:hover": { "&:not(:disabled)": … }`) mean the same thing and make the same class (PRD stories 1–9). An ancestor, child or sibling condition is a plain selector with `&` in it (`"label:hover &"`, `"& > li"`), and needs no special API.

Rejected:

- **Flat compound keys only** (today's `":checked::before"`). Every chain widens the key union. The compound key alone is 5,400 union members and about 80% of today's type instantiations (FINDINGS, Key-typing measurements).
- **Nested objects without `&`** (StyleX's nested condition values, Panda's `_hover: { _focus: … }`). That isn't native CSS, and a developer can't tell a descendant from a compound condition.
- **Named ancestor and sibling APIs** (Panda's `_group*` / `_peer*`, StyleX's `stylex.when.*` with markers). FINDINGS, "Ancestor and sibling conditions": skip. `&` selectors cover them with no new API.

**A selector-list parent.** When a base style's parent is a selector list, the engine resolves `&` as `:is(<list>)`, as native nesting does. Today it pastes the text, so `"h1, h2": { "& span": … }` gives `h1, h2 span`, which is wrong (build 22; FINDINGS, Nesting row). #118 fixes this.

**Recommendation:** confirm.

### 2. Base-style syntax

**Decision (from #110):** base styles keep `&` nesting, so atomic and base styles share one syntax (PRD story 16). The base-styles template needs no migration (build 20, 21).

**Open question: should base styles accept alias keys?** (FINDINGS, "Alias nesting notes", open question 4.) Today `theme.base` allows only `&` nesting (`engine.ts:304-336`), so a global reduced-motion or print rule is written by hand in CSS.

| Option | For | Against |
|---|---|---|
| **Accept aliases in base styles** | Global reduced-motion and print rules use the same named conditions as components. Raw at-rules stay out of styles. | Not in the PRD. A new base-rule order (alias rules after plain base rules) and new tests. |
| Keep base styles at-rule free | No new work. | Global at-rule CSS stays hand-written in the app's own CSS file. |

**Recommendation:** accept aliases in base styles, as an "add" issue of its own after #118, because it takes the same alias resolution #118 builds. Not urgent: no base style needs it today.

### 3. Bare-key error

**Decision (from #110):** a bare `:` / `::` key fails the type check and the build, with a message to write `"&:hover"` (or `"& :hover"` for a descendant) (PRD story 11). A **selector** condition nested inside a pseudo-element (`"&::before": { "&:hover": … }`) fails the build, because it matches nothing (PRD story 12). Panda documents the same rule ("Conditional Styles > Pseudo Elements > Notes").

**Proposed narrowing** (FINDINGS, "Alias nesting notes", "Pseudo-elements end the chain"): apply the pseudo-element error to selector conditions only, and allow an **alias** inside a pseudo-element key (`"&::placeholder": { "@md": … }`). The at-rule wraps the rule, so the CSS is valid and matches. Without the narrowing, the developer writes `"@md": { "&::placeholder": … }` instead, which gives the same CSS.

**Recommendation:** confirm, with the narrowing.

### 4. Key typing

The two options from #110, measured on `apps/backoffice-frontend` with TypeScript 5.9.3 (FINDINGS, Key-typing measurements; `tsc --noEmit --extendedDiagnostics`, median of 3):

- **Option 1:** `` `${string}&${string}` `` plus the alias keys, recursive. A build-time check catches unknown pseudos.
- **Option 2:** Option 1 plus generated csstype `&:` / `&::` keys, for autocomplete. The generated keys must be in **their own mapped type**. In one union with the pattern, TypeScript drops the literals and autocomplete shows nothing ("Option 2, naive").

| | Baseline (today) | Option 1 | Option 2 |
|---|---|---|---|
| Instantiations | 2,544,630 | 491,721 | 494,660 |
| Types | 116,861 | 110,996 | 111,493 |
| Check time | 30.72 s | 4.81 s | 5.14 s |
| Memory used | 1,051,298K | 404,902K | 409,330K |
| Completion after an edit (positions A / B / C) | 5,077 / 5,125 / 4,986 ms | 81 / 52 / 55 ms | 94 / 69 / 68 ms |
| Entries offered | 4,992 | 862 (properties and aliases) | 992 (adds 130 `&:` / `&::` keys) |
| `"&:hovr"` typo | n/a | Accepted by the types, caught by the build | Accepted by the types, caught by the build |
| Bare `":hover"` | Accepted | Rejected | Rejected |

Evidence:

- Both options remove the compound pseudo key (PRD story 38). That key is where the baseline's cost comes from.
- The two options differ by 0.6% in instantiations (2,939), and their check times overlap within run-to-run noise (4.65–5.20 s against 5.00–5.27 s).
- Option 2's completion costs about 13–17 ms more, and it is the only option that lists pseudo-classes at all.
- Neither option catches a typo in the types. In both, the build-time unknown-pseudo check (PRD story 13) is the guard, and Option 2 only adds discovery. Functional pseudos and chains are patterns, so neither option lists them.

**Recommendation: Option 2**, in its own mapped type. Developers can find `&:` keys in the editor (PRD story 14) for less than 1% more type work and a completion delay no one would notice. #118 must keep a type test that `"&:hover"` is offered, so a later refactor can't merge the two mapped types and silently lose autocomplete.

### 5. Merge resolution

**Decision (from #110):** `mergeStyles` first resolves every key path to its full selector inside its at-rules, then merges per resolved selector, at-rules and property. The last argument wins, and the flat and nested forms of one condition override each other and share one class (PRD stories 5, 9, 29, 30). `cssOverrides` keep working as today.

Two consequences follow from sections 9 and 6:

- Stacked aliases resolve with their at-rules in `atRuleAliases` order, so `"@md": { "@reducedMotion": … }` and `"@reducedMotion": { "@md": … }` merge as one key (section 9).
- `"&:hover:focus"` and `"&:focus:hover"` resolve to two different selectors, so they don't merge (section 6).

**Recommendation:** confirm.

### 6. Rule order for chains

The browser compares specificity before order, so the engine's sort only decides **ties** (FINDINGS, "Ordering notes for the ADR", finding 1). Today pseudo rules follow the pseudo-selector list (`mappings.ts:5-12`). An unlisted key, which includes every chain, sorts first, and ties keep the order the files were read in (build 12).

| Option | How it ranks | Evidence |
|---|---|---|
| **(a) Keep the order list** | A chain ranks by its highest listed pseudo, then by its condition count. | Keeps disabled after hover. Needs a rule for pseudos inside `:not()` and other functional pseudos (finding 4). |
| (b) Specificity only | Rank by computed specificity. | `&:hover`, `&:focus`, `&:active` and `&:disabled` are all (0,2,0), so (b) still needs a tiebreak. An alphabetical one puts `:hover` after `:disabled`, so a hovered disabled button would show the hover style (finding 2). Panda v2 sorts ties by selector text ("Upgrading to v2 > Selector ties sort by text, not source order"). StyleX uses fixed priority levels per kind of condition. |

Whatever the option:

- Pseudo rules stay after plain rules. `:where()` adds no specificity, so the group order is all that makes `&:where(label:hover *)` beat a plain rule (finding 5).
- At-rule rules stay after both groups (PRD story 32).
- No tie may stay in first-seen order, which depends on which file the scanner reads first (finding 3).

**Recommendation: option (a)**, with these rules:

1. Rank a chain by its highest listed **top-level** pseudo. `:not(:disabled)` means "not disabled", so the pseudos inside a functional pseudo don't count (finding 4).
2. Then by condition count, so a longer chain comes later.
3. Then by the resolved selector text, a fixed tiebreak that removes first-seen order (finding 3).
4. An unlisted pseudo ranks as position 0, as today.

**Same condition written in two orders** (`&:hover:focus` and `&:focus:hover`, build 18, finding 6). Sorting the pseudos in the class name isn't safe in general: `::before` must stay last, and the argument of `:not()` is a selector. **Recommendation:** accept two classes (they cost only CSS size), and don't add a warning.

**Alias rules with a `&` chain inside** (open question 2): they sort in the at-rule group by their aliases (section 9) first, then by the chain rules above.

### 7. Class-name format

**Decision (from #110):** readable, with no hashing. The name is the alias, then the resolved selector with an `&` marker and whitespace collapsed to dashes, then `prop_token`. The duplicate-class build error stays (PRD story 34). #118 decides the exact escaping. The two candidates measured in #114 (FINDINGS, "Sample class-name lengths"):

- **Format 1** drops a leading `&` together with the `:` after it, and keeps the rest as written.
- **Format 2** turns every `:` into `-`.

| Sample | Format 1 | Format 2 |
|---|---|---|
| Short, `"&:hover"` → `color` | 29 | 29 |
| Typical, `"@md"` → `"&:hover:not(:disabled)"` → `boxShadow` | 54 | 53 |
| Checkbox, `"&:where(label:hover *)"` → `boxShadow` | 50 (today's name) | 50 |
| Long, two aliases → `"label:hover &:not(:disabled)::before"` → `transform` | 77 | 75 |

**Format 2 can collide.** `"& :hover"` (descendant) and `"&:hover"` both become `hover`. The duplicate-class error would catch it, but ordinary keys could reach it. Format 1 keeps them apart, and it keeps today's names for every existing key.

**Recommendation (advisory; #118 decides the escaping):** Format 1. The two formats are within 2 characters of each other, Format 1 can't collide on that pair, and existing class names stay the same. The alias part of a stacked-alias name follows section 9.

### 8. `atRuleAliases`

**Decision (from #110, built in #116):** `theme.atRuleAliases` replaces `theme.mediaQueries`. It maps an alias to a full at-rule string (`"@md": "@media (width >= 768px)"`). Style objects accept only alias keys: a raw at-rule key fails the build. Alias rules sort in the order the aliases are listed, so a later alias wins (`engine.ts:68-74`, `engine.ts:207-241`).

**The width-order check** (built in #116, `validator.ts:136-190`):

- It applies only to `@media` aliases whose whole condition is `(min-width: X)` or `(width >= X)`.
- Those must go narrow to wide, in one unit.
- Every other alias skips the check: `@container`, `@supports`, `max-width`, and combined queries.
- Container widths aren't checked against each other.

FINDINGS ("`@container`") left that as optional. **Recommendation:** keep it as built. A container check can be added later if mixed-up container aliases turn out to be a real mistake.

**Open question 6: the global reduced-motion rule.** The preflight rule (`apps/backoffice-frontend/src/design-engine/css/preflight.css:375-390`) sets every animation and transition duration to `0.01ms !important`. An `!important` in the lower `reset` layer beats every atomic class. So a component can't use `@reducedMotion` to keep a gentle fade for reduced-motion users (FINDINGS, Reduced motion row).

| Option | Result |
|---|---|
| Keep it | Safe by default. The alias can still change which properties move (`transform: none`), but not durations. |
| **Narrow it to animations** (drop the transition lines) | Infinite and decorative animations still stop. Components own their transitions through `@reducedMotion`. A component that hasn't been reviewed would still play its transition. |
| Drop it once components use the alias | Full control, but every component must remember the alias. |

**Recommendation:** keep it until the Fanny Pack UI components have `@reducedMotion` styles, then narrow it to animations. That later change is a template change (comment on #86) and needs no ADR change.

### 9. Nested and stacked aliases

#116 rejects an alias nested inside another (`builder.ts:142-166`), pending this decision. The evidence is in FINDINGS, "Nested and stacked at-rules", with StyleX 0.19.2 and Panda 2.6.0 scratchpad builds.

**Test case.** The panel's base transition is `transform 200ms`. From `@lg` up it is `transform 300ms`. From `@md` up, for a reduced-motion user, it is `none`. At 1200px with reduced motion on, all three rules match, and the right answer is `none`. With the template's order, `@md` is alias 1, `@lg` is 2 and `@reducedMotion` is 5 (counting from 0, so `@sm` is 0). This is the issue's case (`@lg` at `200ms` against the nested `none`) with a base value added and `@lg` moved to `300ms`, so each of the three rules shows; every option gets the same verdict either way.

```ts
"@lg": { transition: "transform 300ms" },
"@md": { "@reducedMotion": { transition: "none" } },
```

| Option | Test case | Nesting swapped | `atRuleAliases` reordered | Who does it |
|---|---|---|---|---|
| Outer alias | ❌ sorts as `@md`, before `@lg`: the panel animates | Changes the result (✅ as `@reducedMotion`) | Follows whichever alias is written outside | Panda: a nested condition goes inside its breakpoint's block |
| Innermost alias | ✅ sorts as `@reducedMotion` | Changes the result ❌ | Follows whichever alias is written inside | Nobody |
| **Last-listed alias, then condition count** | ✅ sorts as `@reducedMotion` (5), after `@lg` (2) | Same ✅ | Moving `@reducedMotion` above the breakpoints makes `@lg` win, the same as for a single `@reducedMotion` rule | Nobody, but it extends "a later alias wins" |
| More conditions win | ✅ | Same ✅ | Ignored for nested rules, so `"@md": { "@lg": … }` beats `@xl` and mobile-first breaks ❌ | StyleX with `enableMediaQueryOrder` off (priority 2400 against 2200, and the class repeated once more) |

StyleX's default isn't an option here: with `enableMediaQueryOrder` on, the last key **written** wins. In the build, the test case gives the right answer only when the nested rule is written after `@lg`. The engine's order never depends on where a key is written in a style.

**Recommendation: last-listed alias, then condition count.**

- Inside the at-rule group, a rule sorts by the position of its last-listed alias.
- If two rules tie, the one with more aliases comes later, so it wins.
- Then the chain rules from section 6 apply.

It gets the test case right. It gives the same answer for swapped nesting. It keeps one rule for developers: the alias listed later wins.

**Class name. Recommendation:** write the aliases in `atRuleAliases` order, whatever order they're written in (`md__reducedMotion__…` for both nestings). Swapped nesting then gives one class and one rule, and merges as one key (section 5). StyleX also gives one class (it orders the at-rules itself). Panda gives two class names on one rule. The other option, source order, gives two classes with the same CSS.

**At-rule nesting in the CSS:** the aliases are nested in `atRuleAliases` order too, outermost first. Nested at-rules are valid in every browser (FINDINGS row, footnote ²), so the engine never joins two `@media` conditions with `and`.

**Depth** (open question 5). **Recommendation:** no limit, like native CSS. Class names grow with each level (the long #114 sample is 77 characters).

**After approval:** #118's acceptance criteria get these items:

- the decided sort and class name;
- removing #116's nested-alias error and the matching type restriction (`types.ts:28-31`);
- unit tests;
- a playground demo.

### 10. `@starting-style` aliases

#116 rejects a `@starting-style` alias (`validator.ts:93-94`, `:122`), pending this decision. The evidence is in FINDINGS, "`@starting-style`" (reworked in #117).

A starting value has the same specificity as the plain rule. It works only if it comes after every other rule for the same property. A later breakpoint rule overrides it, and then the element has nothing to transition from.

The scratchpad builds:

- **StyleX** has no docs for it, but accepts it. It gives the rule priority 6000, so it sorts after everything, and adds a `:not(#\#)` boost, so it beats everything whatever the order.
- **Panda** emits a top-level `_starting` last of all.
- **Panda** writes `md: { _starting: … }` inside the `md` block, where a wider breakpoint can still override it.

**Should `atRuleAliases` accept it? Recommendation: yes.** Rejecting it (keeping #116's error) is the alternative: developers would then write enter transitions in hand-written CSS, outside the atomic classes. `"@starting": "@starting-style"` is a valid alias value (it has no prelude). #116's validator lets `@starting-style` through without the "needs a condition" check.

**How it sorts:**

| Option | For | Against |
|---|---|---|
| **The engine always sorts starting-style rules after every other alias rule** | The developer can't get it wrong, and the alias can go anywhere in the list. Matches StyleX, and Panda's top-level `_starting`. | One special case in the sort. |
| A build check that the starting-style alias is listed last | No sort change. | A rule the developer must know, which the engine could have applied for them. |

**Recommendation:** the engine sorts it last.

- A rule that has a starting-style alias sorts after every rule that has none.
- Among those rules, section 9 applies to their other aliases.
- `"@md": { "@starting": … }` and `"&:popover-open": { "@starting": … }` work once #118 builds nesting.

**Follow-up:**

- Add `"@starting": "@starting-style"` to the theme template's example aliases, with a comment on #86.
- In the README, add the caveat that a starting value needs a `transition` on the same element.

### 11. Verdicts for approval

Every proposed verdict in FINDINGS. "Covered by" means the issue that already builds it, with no new issue. An **add** without that note gets its own issue after approval. Each such issue is blocked by #118 when it uses conditions.

| # | Group | Feature | Proposed verdict | Follow-up | Maintainer decision |
|---|---|---|---|---|---|
| 1 | At-rules | Reduced motion | Add | Covered by #116 (alias in the template) | Approved: add, covered by #116 |
| 2 | At-rules | Color scheme | Add; prefer color tokens | Covered by #116 | Approved: add, covered by #116 |
| 3 | At-rules | Hover / pointer | Add | Covered by #116 | Approved: add, covered by #116 |
| 4 | At-rules | Print | Add | Covered by #116 | Approved: add, covered by #116 |
| 5 | At-rules | Range syntax | Add | Covered by #116 (done) | Approved: add, covered by #116 |
| 6 | At-rules | `@container` | Add (caveat: needs a container on an ancestor) | Covered by #116 | Approved: add, covered by #116 |
| 7 | At-rules | `@supports` | Add | Covered by #116 | Approved: add, covered by #116 |
| 8 | At-rules | `@starting-style` | Add; the engine sorts it last (section 10) | Small change to #116's validator and sort, plus a template alias (#86 comment). Its own issue, or part of #118 | Approved: add, part of #118 |
| 9 | At-rules | `@scope` | Handle in global CSS | None | Approved: handle in global CSS |
| 10 | At-rules | `@property` | Handle in global CSS | None | Approved: handle in global CSS |
| 11 | At-rules | Keyframes next to a component | Skip | None | Approved: skip |
| 12 | At-rules | Nested and stacked at-rules | Add; last-listed alias, then condition count; aliases in `atRuleAliases` order in the class name (section 9) | Covered by #118 (acceptance criteria added after approval) | Approved: add, covered by #118, but sorted by the **outer** alias (Panda's approach), not the recommendation. Class names list aliases in the order written; #118 adds a README Roadmap note that the design may be revisited |
| 13 | Selectors | Chained pseudo-classes | Add | Covered by #118 | Approved: add, covered by #118 |
| 14 | Selectors | Pseudo-states inside breakpoints | Add | Covered by #116 + #118 | Approved: add, covered by #116 + #118 |
| 15 | Selectors | Ancestor and sibling conditions | Add with `&` selectors; skip `group` / `peer` / `when` APIs | Covered by #118 | Approved: plain & selectors, covered by #118; skip group/peer/when helpers |
| 16 | Selectors | Nesting (`&`, flat vs nested) | Add, including the `:is()` fix for a selector-list parent | Covered by #118 | Approved: add, covered by #118, including the `:is()` fix |
| 17 | Values | Custom property keys | Add | **Own issue** | Approved: add, own issue (type `--` keys and fix the camelCase rename) |
| 18 | Values | Value fallbacks (arrays) | Skip; use a `@supports` alias | None | Changed: add, own issue. An array in CSS order (`minHeight: ["100vh", "100dvh"]`) writes one class with both declarations, and theme tokens can hold the same array (`sizes.screenHeight`). The issue adds a README section with examples of both |
| 19 | Values | `!important` | Skip | None | Approved: skip; keep the validator error and add the reason to its message ("`css()` already makes the last argument win") |
| 20 | Values | `defineVars` / `createTheme` | Skip a new API; keep `colorModes` | None | Approved: skip; keep `colorModes` (subtree themes and `@property` in global CSS) |
| 21 | Values | Recipes (#20) | Skip | Findings comment on #20 | Approved: skip; comment the findings on #20 and re-scope it as a docs issue for a README "Variants" section (lookup objects, `Button` as the example) |
| 22 | Values | Dynamic values (#24) | Skip; close #24 | Close #24 | Approved: skip; comment the findings on #24 and close it |
| 23 | Values | Class names from values | Skip `boxShadow` reordering; add a value collision check | **Own issue** (collision check) | Changed: a lossless class-name encoding instead of the collision check, part of #118. A space becomes `_` and a literal `_` becomes `\_` (Tailwind style); whitespace runs collapse except inside quoted strings. Different values can't share a class, so the pseudo-state collision check can go too. The token lookup collapses whitespace first, so a hand-written copy of a theme shadow gets the token name. No `boxShadow` reordering. The template comment is reworded (#86 comment) |

The open questions from "Alias nesting notes" have these verdicts:

| # | Question | Proposed answer | Maintainer decision |
|---|---|---|---|
| Q1 | Stacked alias sort | Last-listed alias, then condition count (section 9) | Approved: outer alias (the alias written outside) |
| Q2 | Alias with a `&` chain inside | Aliases first, then the chain rules (section 6) | Approved: aliases first (outer alias), then the chain rules |
| Q3 | Stacked alias class name | Aliases in `atRuleAliases` order (section 9) | Approved: aliases in the order written (follows the outer-alias sort, so swapped nesting gives two classes) |
| Q4 | Aliases in base styles | Add, own issue after #118 (section 2) | Approved: add, own issue after #118 |
| Q5 | Depth limit | None (section 9) | Approved: no limit |
| Q6 | Global reduced-motion rule | Keep, narrow to animations later (section 8) | Changed: narrow now, own issue. Drop the transition lines from the preflight rule and add `@reducedMotion` styles to the Fanny Pack UI components in the same change (template change, #86 comment). The README Roadmap note then says to write `@reducedMotion` at the outer level |

The decisions in sections 1–10, for the same column:

| Section | Decision | Recommendation | Maintainer decision |
|---|---|---|---|
| 1 | Condition syntax | Confirm `&` nesting | |
| 2 | Base-style syntax | Confirm | |
| 3 | Bare-key error | Confirm, with the alias-under-pseudo-element narrowing | |
| 4 | Key typing | Option 2, own mapped type | |
| 5 | Merge resolution | Confirm | |
| 6 | Chain rule order | (a): top-level pseudos, then condition count, then selector text; same condition in two orders stays two classes | |
| 7 | Class-name format | Format 1 | |
| 8 | `atRuleAliases` | Confirm; width check stays `@media` only | |
| 9 | Nested aliases | Last-listed alias, then condition count; `atRuleAliases` order in the class name; no depth limit | Changed: outer alias sort (Panda's approach); aliases in the order written in the class name; no depth limit (see row 12, Q1, Q3, Q5) |
| 10 | `@starting-style` | Accept; the engine sorts it last | Approved: accept; the engine sorts it last, part of #118 (row 8) |

### 12. After approval

Not done in #117:

1. Update this ADR with the maintainer's decisions, and set its status to `accepted`.
2. Add nested aliases to #118's acceptance criteria (section 9).
3. Create one issue per approved "add" that has no "covered by" note. With today's verdicts that is:
   - custom property keys;
   - the value collision check;
   - aliases in base styles, if Q4 is approved;
   - `@starting-style`, if it isn't folded into #118.

   Each is blocked by #118 when it uses conditions.
4. Remove the #117 links from #116's errors as their features are built (`validator.ts:93-94`, `builder.ts:142-143`).

## Considered options

The options for each decision are in its section above. In short:

- **Condition syntax:** native `&` nesting (chosen in #110), flat compound keys, or nested objects without `&`.
- **Key typing:** Option 1 (pattern only) or Option 2 (pattern plus generated `&:` keys).
- **Chain order:** (a) the order list with a ranking rule, or (b) specificity only with a tiebreak.
- **Class names:** Format 1 or Format 2.
- **Nested aliases:** outer alias, innermost alias, last-listed alias then condition count, or more conditions win. For the class name: `atRuleAliases` order or source order.
- **`@starting-style`:** reject, accept with an engine sort, or accept with a "listed last" build check.

## Consequences

- **Fewer types and faster checks.** Either typing option cuts the backoffice frontend's type check from about 31 s to about 5 s, and editor completion from about 5 s to under 100 ms.
- **One rule for which condition wins:** a later pseudo in the list, a later alias in `atRuleAliases`, a starting value last. Developers order the theme, not their style objects.
- **Readable class names stay, and grow with nesting.** The longest #114 sample is 77 characters. Names don't depend on where a key is written.
- **#118 gets bigger.** It builds nesting, the chain sort, nested aliases and the bare-key migration in one change, so the build never breaks between steps.
- **The ADR is not final until approved.** No "add" issue exists before then, and #116's errors keep pointing at #117 until the features are built.
