# Design Engine conditions, key typing, rule order and at-rule aliases

> Was backops-solidjs ADR 0005 (moved with the package, backops-solidjs#129). Issue numbers and paths such as `packages/design-engine` below refer to backops-solidjs at that time.

## Status

accepted (verdict checkpoint, #36). The maintainer approved or changed every draft decision. Each section below states the decision. Where it differs from the draft recommendation, the section says so. The verdict tables in section 12 record each answer.

## Context and decision

The Design Engine (`packages/design-engine`) writes one atomic class per property and condition. Its condition keys were bare (`":hover"`, `":checked::before"`) and one level deep, and its breakpoints were plain widths in `theme.mediaQueries`. PRD #29 plans three changes:

- `atRuleAliases` in place of `mediaQueries` (#35, done);
- native `&` nesting (#37);
- one issue per approved "add" from an audit against native CSS, StyleX and Panda CSS.

The evidence is in [`FINDINGS.md`](../feature-requests/design-engine-audit/FINDINGS.md):

- **At-rules** (#30, plus the two rows #36 added or reworked: `@starting-style`, and Nested and stacked at-rules).
- **Selectors and conditions** (#31), with "Ordering notes for the ADR".
- **Values, theme and API** (#32).
- **Key-typing measurements** (#33).
- **Alias nesting notes for the ADR**, with open questions 1–6.

"FINDINGS" below means that file, and "build N" means its scratchpad build N.

Sections 1–3, 5 and 9 confirm what PRD #29 already decided. Sections 2, 3 and 9 also settle open questions: aliases in base styles (Q4), the pseudo-element narrowing, and the global reduced-motion rule (Q6). Sections 4, 6, 7, 8, 10 and 11 were open choices.

### 1. Condition syntax

**Decision (from #29, confirmed):** conditions use native CSS nesting with `&`, at any depth.
- The flat form (`"&:hover:not(:disabled)"`) and the nested form (`"&:hover": { "&:not(:disabled)": … }`) mean the same thing and make the same class (PRD stories 1–9).
- An ancestor, child or sibling condition is a plain selector with `&` in it (`"label:hover &"`, `"& > li"`). It needs no special API.

Rejected:

- **Flat compound keys only** (today's `":checked::before"`). Every chain widens the key union. The compound key alone is 5,400 union members and about 80% of today's type instantiations (FINDINGS, Key-typing measurements).
- **Nested objects without `&`** (StyleX's nested condition values, Panda's `_hover: { _focus: … }`). That isn't native CSS, and a developer can't tell a descendant from a compound condition.
- **Named ancestor and sibling APIs** (Panda's `_group*` / `_peer*`, StyleX's `stylex.when.*` with markers). FINDINGS, "Ancestor and sibling conditions": skip. `&` selectors cover them with no new API.

**A selector-list parent.** When a base style's parent is a selector list, the engine resolves `&` as `:is(<list>)`, as native nesting does. Today it pastes the text, so `"h1, h2": { "& span": … }` gives `h1, h2 span`, which also matches every `h1` (build 22; FINDINGS, Nesting row). #37 fixes it to give `:is(h1, h2) span`.

**Amended in #37 planning (section 14, A1):** the `:is()` rule is wider, and it applies to base styles and `css()` alike. `&` always stands for the parent wrapped in `:is()`, as in native CSS. The engine writes the plain parent text only when the parent is a single compound selector (no top-level comma or combinator), because `:is()` around one compound selector changes nothing. An atomic parent can be a list (`"&:hover, &:focus-visible"`) or have a combinator (`"label:hover &"`), so the first wording ("base styles only") was wrong.

### 2. Base-style syntax

**Decision (from #29, confirmed):** base styles keep `&` nesting, so atomic and base styles share one syntax (PRD story 16). The base-styles template needs no migration (builds 20, 21).

**Aliases in base styles** (FINDINGS, "Alias nesting notes", open question 4). Today `theme.base` allows only `&` nesting (`engine.ts:304-335`), so a global reduced-motion or print rule is written by hand in CSS.

| Option | For | Against |
|---|---|---|
| **Accept aliases in base styles** (chosen) | Global reduced-motion and print rules use the same named conditions as components. Raw at-rules stay out of styles. | Not in the PRD. A new base-rule order (alias rules after plain base rules) and new tests. |
| Keep base styles at-rule free | No new work. | Global at-rule CSS stays hand-written in the app's own CSS file. |

**Decision:** accept aliases in base styles, as an "add" issue of its own after #37, because it uses the same alias resolution #37 builds. It isn't urgent, since no base style needs it today.

### 3. Bare-key error

**Decision (from #29, confirmed):**
- A bare `:` / `::` key fails the type check and the build. The message says to write `"&:hover"`, or `"& :hover"` for a descendant (PRD story 11).
- **Any key nested inside a pseudo-element fails the build, aliases included** (PRD story 12). A selector condition (`"&::before": { "&:hover": … }`) matches nothing. An at-rule nested in a pseudo-element (`"&::placeholder": { "@md": … }`) is ignored by native CSS (MDN, "& nesting selector > Cannot represent pseudo-elements").
- The alias error says to write `"@md": { "&::placeholder": … }` instead.
- Panda documents the same rule for selectors ("Conditional Styles > Pseudo Elements > Notes").

**Changed from the draft:** the draft proposed allowing an alias inside a pseudo-element key (FINDINGS, "Pseudo-elements end the chain"). That key order would do nothing in a real stylesheet, so the narrowing was dropped and the FINDINGS note is corrected.

**Amended in #37 planning (section 14, A3): the alias part above is reversed.** MDN describes older behavior. The current CSS Nesting spec (§5, nested declarations rules) says a nested declarations rule "matches the exact same elements and pseudo-elements as its parent style rule", so `"&::placeholder": { "@md": … }` styles the placeholder at `@md`, the same as `"@md": { "&::placeholder": … }`. The engine allows it, and the two forms merge as one key (section 5). Only a **selector** key under a pseudo-element stays a build error, because `&` can't represent a pseudo-element (CSS Nesting §4). Its message suggests `"&:hover::before"`, or a flat chain such as `"&::part(tab):hover"`.

### 4. Key typing

The two options from #29, measured on `apps/backoffice-frontend` with TypeScript 5.9.3 (FINDINGS, Key-typing measurements; `tsc --noEmit --extendedDiagnostics`, median of 3):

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

**Decision: Option 2**, in its own mapped type. Developers can find `&:` keys in the editor (PRD story 14) for less than 1% more type work, and the completion delay is too small to notice. #37 must keep a type test that `"&:hover"` is offered, so a later refactor can't merge the two mapped types and silently lose autocomplete.

### 5. Merge resolution

**Decision (from #29, confirmed):** `mergeStyles` first resolves every key path to its full selector inside its at-rules. It then merges per resolved selector, at-rules and property.
- The last argument wins.
- The flat and nested forms of one condition override each other and share one class (PRD stories 5, 9, 29, 30).
- `cssOverrides` keep working as today.

What follows from sections 7, 8 and 10:

- **Stacked aliases keep the order written** (section 10). So `"@md": { "@reducedMotion": … }` and `"@reducedMotion": { "@md": … }` are two keys and two classes, and neither overrides the other. They also sort differently.
- **An alias's place next to a selector isn't part of the key.** `"@md": { "&:hover": … }` and `"&:hover": { "@md": … }` resolve to the same selector and at-rule, so they merge as one key. The class takes the winning argument's form (section 8).
- **The same pseudos in two orders don't merge.** `"&:hover:focus"` and `"&:focus:hover"` resolve to two different selectors (section 7).
- **Merging is per selector.** A conditional `css()` argument such as `isDisabled && { color: "gray" }` overrides only the plain `color`. It doesn't remove a `&:hover` rule from an earlier argument, unlike StyleX, where a later value replaces the whole property. To drop the hover style, write `!isDisabled && { "&:hover": … }`. The README and #37 add this note.

### 6. Pseudo-state order

The browser compares specificity before order, so the engine's sort only decides **ties**: two rules with the same specificity for the same property (FINDINGS, "Ordering notes for the ADR", finding 1). Today pseudo rules follow a six-item list (`mappings.ts:5-12`: `:hover`, `:focus`, `:focus-visible`, `:active`, `:disabled`, `::placeholder`). An unlisted pseudo sorts before the listed ones.

The scratchpad builds (FINDINGS, "Ordering notes for the ADR"):

- **StyleX 0.19.2** ranks each pseudo-class with a number priority. A pseudo-class it doesn't rank gets the default, 3040, the same number as a made-up `:zzz-fake`. `:focus-visible`, `:user-valid` and `:open` all get 3040, so none of them has a rank of its own. `:focus-visible` (3040) and `:disabled` (3092) sort below `:hover` (3130), and `:checked` and `:indeterminate` tie (3101).
- **Panda 2.6.0** writes conditions in a fixed order (the `all.css` build). Its `_hover` compiles to `:is(:hover, [data-hover])` and sorts in hover's position. It has no condition for some pseudo-states, and it puts `:disabled` before the interaction states.

| Option | For | Against |
|---|---|---|
| **An ordered list, where position is the rank** (chosen) | One list to read and edit. A new pseudo goes between two neighbours with no renumbering. | Every pseudo-state must be in the list, or it falls back to "sorts first". |
| Number priorities (StyleX) | Gaps leave room for later additions. | Ties and unranked pseudos still need rules, and the numbers say less than a list does. |

**Decision:** keep an ordered list in `mappings.ts` and extend it to cover every pseudo-state.
- It is based on Panda 2.6.0's output order, with `:disabled` moved last.
- The pseudo-states Panda lacks go next to their closest Panda neighbours, using StyleX's grouping.
- Form and validation states come before interaction states, so a hovered invalid field shows the hover style.
- `:focus-visible` stays after `:hover` and `:focus`, as today. StyleX ranks it below `:hover`.

From first (loses a tie) to last (wins a tie):

1. **Structure:** `:root`, `:scope`, `:has()`, `:first-child`, `:last-child`, `:only-child`, `:first-of-type`, `:last-of-type`, `:only-of-type`, `:nth-child()`, `:nth-last-child()`, `:nth-of-type()`, `:nth-last-of-type()`.
2. **Links and location:** `:link`, `:any-link`, `:local-link`, `:target-within`, `:target`, `:visited`, `:dir()`, `:lang()`.
3. **Form and validation:** `:enabled`, `:optional`, `:read-write`, `:default`, `:autofill`, `:empty`, `:focus-within`, `:required`, `:read-only`, `:placeholder-shown`, `:in-range`, `:out-of-range`, `:checked`, `:indeterminate`, `:blank`, `:valid`, `:invalid`, `:user-valid`, `:user-invalid`.
4. **Element and media state:** `:defined`, `:open`, `:popover-open`, `:modal`, `:fullscreen`, `:picture-in-picture`, `:paused`, `:playing`, `:current`, `:past`, `:future`.
5. **Interaction:** `:hover`, `:focus`, `:focus-visible`, `:active`.
6. **Disabled:** `:disabled`. A disabled element still matches `:hover`, so `:disabled` comes last.

Functional pseudos:

- **`:is()` and `:where()`** rank like the highest-listed pseudo inside them. Panda's `_hover` (`:is(:hover, [data-hover])`) sorts as hover.
- **`:not()`** sorts first. `:not(:disabled)` means "enabled", so it must not take `:disabled`'s place.
- **`:has()`** keeps its fixed place in group 1, whatever its argument. The element's own state beats the state of its children, the same as `:focus-within`, so `:has(:focus-visible)` loses to `:hover`.
- A key with no listed pseudo inside it sorts first. Among the keys that sort first, shorthands still come before their longhands, and then the selector text breaks ties (section 7).
- **A list key** (`"&:hover, &:focus-visible"`) ranks like `:is()`: by its highest-listed pseudo. (Amended in #37 planning, section 14, A2.)

Pseudo-element rules (`::before`, `::placeholder`) stay a group of their own, after the pseudo-class rules. A pseudo-element rule styles its own box, not the element, so it never competes with a pseudo-class rule. So `::placeholder`, which is in today's list, leaves it.

**README:** #37 adds a section on changing a winner:
- nest one condition inside the other, or write a compound selector, so the rule you want has the higher specificity;
- if a `:has()` style needs to win, nest it: `"&:hover": { "&:has(:focus-visible)": … }`;
- the per-selector merge note from section 5.

### 7. Rule order for chains

Today an unlisted key, which includes every chain, sorts first. Ties keep the order the files were read in (build 12).

| Option | How it ranks | Evidence |
|---|---|---|
| **(a) The order list** (chosen) | A chain ranks by its highest-listed pseudo in the section 6 list, then by its condition count. | Keeps `:disabled` after `:hover`. Needs a rule for pseudos inside functional pseudos (finding 4), which section 6 gives. |
| (b) Specificity only | Rank by computed specificity. | `&:hover`, `&:focus`, `&:active` and `&:disabled` are all (0,2,0), so (b) still needs a tiebreak. An alphabetical one puts `:hover` after `:disabled`, so a hovered disabled button would show the hover style (finding 2). Panda v2 sorts ties by selector text ("Upgrading to v2 > Selector ties sort by text, not source order"). StyleX uses fixed priority levels per kind of condition. |

Whatever the option:

- Pseudo rules stay after plain rules. `:where()` adds no specificity, so the group order is all that makes `&:where(label:hover *)` beat a plain rule (finding 5).
- At-rule rules stay after both groups (PRD story 32).
- No tie may stay in first-seen order, which depends on which file the scanner reads first (finding 3).
- **A shorthand still comes before the longhands it covers**, in every group, as today (`byDepth`, `engine.ts:127`, used by `sortRules` at `:135`). So a later `css()` argument's `marginInline` beats an earlier `margin`. The selector-text tiebreak comes only after this step. The resolved selector holds the class, and the class holds the property, so a text sort alone would put `…__marginInline_…` before `…__margin_…` (`I` sorts before `_`) and let the earlier `margin` win.

**Decision: option (a)**, with these rules:

1. Rank a chain by its highest-listed pseudo in the section 6 list. `:is()` and `:where()` rank by their highest-listed argument, `:not()` sorts first, and `:has()` keeps its fixed place. A key with no listed pseudo ranks first. (The draft ignored every pseudo inside a functional pseudo. Section 6 replaces that rule.)
2. Then by condition count, so a longer chain comes later. The count is the number of simple selectors other than the atomic class, at the top level only: arguments inside `:not()`, `:is()` or `:where()` don't add to it. (Amended in #37 planning, section 14, A5.)
3. Then shorthands before the longhands they cover (`byDepth`).
4. Then by the resolved selector text, a fixed tiebreak that removes first-seen order (finding 3).

**The same condition written in two orders** (`&:hover:focus` and `&:focus:hover`; build 18, finding 6). Sorting the pseudos in the class name isn't safe in general: `::before` must stay last, and the argument of `:not()` is a selector. **Decision:** accept two classes (they cost only CSS size), with no warning.

**Alias rules with a `&` chain inside** (open question 2) sort in the at-rule group by their aliases first (section 10), then by the chain rules above.

### 8. Class-name format

**Decision:** readable, with no hashing. The class is the condition path in the order written.

**How a class name is built.** Walk the keys from the outside in, in the order written:

1. An alias adds a part of its own (`@md`).
2. Selector keys that come one after another, with no alias between them, are resolved into one part (`&:hover` then `&:not(:disabled)` → `&:hover:not(:disabled)`).
3. The parts are joined by `__`, then comes `{prop}_{value}`.

| Written as | Class name |
|---|---|
| `"&:hover"` | `&:hover__color_red` |
| `"&:hover": { "&:not(:disabled)": … }` | `&:hover:not(:disabled)__color_red` |
| `"&:hover:not(:disabled)"` | `&:hover:not(:disabled)__color_red` (same class as above) |
| `"@md": { "&:hover": … }` | `@md__&:hover__color_red` |
| `"&:hover": { "@md": … }` | `&:hover__@md__color_red` (same CSS rule as above, different class) |
| `"&:hover": { "@md": { "&:focus": … } }` | `&:hover__@md__&:focus__color_red` (the alias splits the selector) |
| `"@md": { "@reducedMotion": … }` | `@md__@reducedMotion__color_red` |
| `"@reducedMotion": { "@md": … }` | `@reducedMotion__@md__color_red` (different class, and it sorts differently; section 10) |

When two forms make the same CSS rule with different classes (rows 4 and 5), the stylesheet carries a duplicate rule. That cost is accepted so that a class always mirrors the code. The two forms still merge as one key (section 5).

- The key keeps every character as written: `@`, `:`, `::`, `&`, brackets and parentheses. That extends #35's QA change, which made every class prefix keep its key's `:` or `@` (README, "Class name format"), so `":hover"` and an alias `"@hover"` can't make the same class.
- **The duplicate-class build error stays** (PRD story 34) as a safety net. The build fails when two rules that differ in selector, at-rules, property or value make one class. Today's check compares only pseudo-state conditions (`engine.ts:224-233`); #37 widens it to the whole rule. The encoding below means it shouldn't fire, but if a gap in the encoding is ever missed, the build fails loudly instead of silently dropping a rule.
- #37 builds the format and its escaping.

The rules:

- **The leading `&` is kept.** `"&:hover"` gives `&:hover__…`, so every pseudo-state class name changes once (today `:hover__…`). The class then shows the key exactly as written. No special case is needed to keep `"&.a &"` and `".a &"` apart.
- **Selectors use the value encoding** from row 23:
  - Outside quoted strings, a run of whitespace becomes one `_`.
  - Inside a quoted string, each space becomes `_` (no collapsing, since the spaces are part of the value). Any other whitespace character inside quotes, such as a tab, fails the build with a message to write it as a CSS escape (`\9 ` for a tab).
  - A literal `\` becomes `\\`, and then a literal `_` becomes `\_`. Escaping `\` first keeps `Foo\ Bar` (an escaped space, `Foo\\_Bar`) apart from `Foo_Bar` (`Foo\_Bar`).
  - So outside quoted strings `__` appears only between parts, and different keys can't make one class. `"& :hover"` (descendant) gives `&_:hover__…`, which can't collide with `&:hover__…`.
- **No hash and no parent marker in the CSS.** The `&` is only a character in the class name. The stylesheet replaces `&` with the escaped class itself, so the CSS stays flat and the class is already unique per selector, aliases, property and value. `&` is valid in an HTML `class` attribute, and `cssEscape` (`engine.ts:30`) escapes it in the stylesheet. Only a developer's own `querySelector` call needs `CSS.escape()`, as the README already says.

The #33 samples (FINDINGS, "Sample class-name lengths"), in this format:

| Sample | Class name | Class | Selector |
|---|---|---|---|
| Short, `"&:hover"` → `color` | `&:hover__color_primaryFillColor` | 31 | 40 |
| Typical, `"@md"` → `"&:hover:not(:disabled)"` → `boxShadow` | `@md__&:hover:not(:disabled)__boxShadow_boxShadows-surface` | 57 | 86 |
| Checkbox, `"&:where(label:hover *)"` → `boxShadow` | `&:where(label:hover_*)__boxShadow_boxShadows-surface` | 52 | 80 |
| Long, `"@md"` → `"@reducedMotion"` → `"label:hover &:not(:disabled)::before"` → `transform` | `@md__@reducedMotion__label:hover_&:not(:disabled)::before__transform_[scale(1)]` | 79 | 129 |

The long sample's selector is `label:hover .\@md__\@reducedMotion__label\:hover_\&…\[scale\(1\)\]:not(:disabled)::before`: the `&` became the escaped class, with no space before `:not`.

**Changed from the draft.** The draft compared #33's Format 1 and Format 2 and recommended Format 1. Both were written before #35's QA change: they drop `:` and `@` from the prefix (`hover__…`, `md__…`) and collapse whitespace to `-`. Format 2 could also collide (`"& :hover"` and `"&:hover"` both became `hover`). The format above replaces both.

### 9. `atRuleAliases`

**Decision (from #29, built in #35, confirmed):** `theme.atRuleAliases` replaces `theme.mediaQueries`.
- It maps an alias to a full at-rule string (`"@md": "@media (width >= 768px)"`).
- Style objects accept only alias keys, so a raw at-rule key fails the build.
- Alias rules sort in the order the aliases are listed, so a later alias wins (`engine.ts:68-74`, `engine.ts:207-241`).

**The width-order check** (built in #35, `validator.ts:136-193`, confirmed as built):

- It applies only to `@media` aliases whose whole condition is `(min-width: X)` or `(width >= X)`.
- Those must go narrow to wide, in one unit.
- Every other alias skips the check: `@container`, `@supports`, `max-width`, and combined queries.
- Container widths aren't checked against each other. FINDINGS ("`@container`") left that check optional. It can be added later if mixed-up container aliases turn out to be a real mistake.

**The global reduced-motion rule** (open question 6). The preflight rule (`apps/backoffice-frontend/src/design-engine/css/preflight.css:374-390`) sets every animation and transition duration to `0.01ms !important`. An `!important` in the lower `reset` layer beats every atomic class. So a component can't use `@reducedMotion` to keep a gentle fade for reduced-motion users (FINDINGS, Reduced motion row).

| Option | Result |
|---|---|
| Keep it | Safe by default. The alias can still change which properties move (`transform: none`), but not durations. |
| **Narrow it to animations** (drop the transition lines; chosen) | Infinite and decorative animations still stop. Components own their transitions through `@reducedMotion`. |
| Drop it once components use the alias | Full control, but every component must remember the alias. |

**Decision:** narrow it now, in an issue of its own.
- Drop the transition lines from the preflight rule.
- In the same change, add `@reducedMotion` styles to the Design Engine Components, so no component plays an unreviewed transition. This is a template change, so it gets a #18 comment.
- The README Roadmap note says to write `@reducedMotion` at the outer level (section 10).

The draft had recommended keeping the rule until the components had `@reducedMotion` styles.

### 10. Nested and stacked aliases

#35 rejects an alias nested inside another (`builder.ts:142-169`), pending this decision. The evidence is in FINDINGS, "Nested and stacked at-rules", with StyleX 0.19.2 and Panda 2.6.0 scratchpad builds.

**Test case.** The panel's base transition is `transform 200ms`. From `@lg` up it is `transform 300ms`. From `@md` up, for a reduced-motion user, it is `none`. At 1200px with reduced motion on, all three rules match, and the right answer is `none`.
- In the template's order, `@md` is alias 1, `@lg` is 2 and `@reducedMotion` is 5 (counting from 0, so `@sm` is 0).
- This is the issue's case (`@lg` at `200ms` against the nested `none`), with a base value added and `@lg` moved to `300ms` so each of the three rules shows. Every option gets the same verdict either way.

```ts
"@lg": { transition: "transform 300ms" },
"@md": { "@reducedMotion": { transition: "none" } },
```

| Option | Test case | Nesting swapped | `atRuleAliases` reordered | Who does it |
|---|---|---|---|---|
| **Outer alias** (chosen) | ❌ sorts as `@md`, before `@lg`: the panel animates | Changes the result (✅ as `@reducedMotion`) | Follows whichever alias is written outside | Panda: a nested condition goes inside its breakpoint's block |
| Innermost alias | ✅ sorts as `@reducedMotion` | Changes the result ❌ | Follows whichever alias is written inside | Nobody |
| Last-listed alias, then condition count (the draft recommendation) | ✅ sorts as `@reducedMotion` (5), after `@lg` (2) | Same ✅ | Moving `@reducedMotion` above the breakpoints makes `@lg` win, the same as for a single `@reducedMotion` rule | Nobody, but it extends "a later alias wins" |
| More conditions win | ✅ | Same ✅ | Ignored for nested rules, so `"@md": { "@lg": … }` beats `@xl` and mobile-first breaks ❌ | StyleX with `enableMediaQueryOrder` off (priority 2400 against 2200, and the class repeated once more) |

StyleX's default isn't an option here: with `enableMediaQueryOrder` on, the last key **written** wins. In the build, the test case gives the right answer only when the nested rule is written after `@lg`. The engine's order never depends on where a key is written in a style.

**Decision: sort by the outer alias (Panda's approach).** Changed from the draft.
- Inside the at-rule group, a rule sorts by the position of its outer alias, the one written outside.
- Rules with the same outer alias compare their next aliases the same way, in the order written. A rule whose aliases stop sooner comes first. (Tie rule, decided after the walkthrough.)
- Then the chain rules from section 7 apply, including shorthands before longhands.

**Why the tie rule.** Every alias rule has the same specificity (one class), so the later rule in the stylesheet wins. Without the tie rule, two rules with the same outer alias would fall to section 7's selector-text tiebreak, and the winner would depend on how the class names sort alphabetically. With it, the winner always comes from the order of `atRuleAliases`, the same as for single-alias rules. The order is `@sm` 0, `@md` 1, `@lg` 2, a custom `@touch` (`pointer: coarse`) 3, `@reducedMotion` 5:

| Case | Rules | Both match when | Order with the tie rule | Winner | Without it (alphabetical) |
|---|---|---|---|---|---|
| A: nested against its parent | `"@md": { transition: "transform 300ms", "@reducedMotion": { transition: "none" } }` | 800px, reduced motion on | `@md` first (its aliases stop sooner), then `@md` → `@reducedMotion` | `none` ✅ | `\@md__\@reducedMotion…` sorts before `\@md__transition…`, so `transform 300ms` wins ❌ |
| B: two nested rules | `"@md": { "@touch": { transition: "transform 150ms" }, "@reducedMotion": { transition: "none" } }` | tablet, reduced motion on | `@md` → `@touch` (3), then `@md` → `@reducedMotion` (5) | `none` ✅ | `@reducedMotion` sorts before `@touch`, so `transform 150ms` wins ❌ |

So a nested rule always beats its plain parent, like a nested selector, and renaming an alias never changes a winner.

**README:** #37 adds a "How nested aliases sort" section with both cases above, written as before/after code and the generated CSS:
1. The outer alias decides the place: `"@md": { "@reducedMotion": … }` sorts with `@md`, and `"@reducedMotion": { "@md": … }` sorts with `@reducedMotion`. So write `@reducedMotion` outside to make it beat `@lg`.
2. Same outer alias: the plain parent comes first, so the nested rule wins (Case A).
3. Same outer alias, both nested: the next alias's place in `atRuleAliases` decides (Case B). Reorder `atRuleAliases` to change it, never rename.

The rule is simple to read off the code: the outer alias decides. The test case's right answer comes from writing `@reducedMotion` outside: `"@reducedMotion": { "@md": { transition: "none" } }` sorts as alias 5, after `@lg`. #37 adds a README Roadmap note that says so, and that this design may be revisited.

**Class name:** aliases in the order written (section 8). `"@md": { "@reducedMotion": … }` gives `@md__@reducedMotion__…`, and the swapped nesting gives `@reducedMotion__@md__…`. Two classes are right here, because the two nestings sort to different places. Panda also gives two class names. StyleX gives one, because it orders the at-rules itself.

**At-rule nesting in the CSS:** the aliases are nested in the order written, outermost first. Nested at-rules are valid in every browser (FINDINGS row, footnote ²), so the engine never joins two `@media` conditions with `and`.

**Depth** (open question 5). **Decision:** no limit, like native CSS. Class names grow with each level (the long sample in section 8 is 79 characters).

### 11. `@starting-style` aliases

#35 rejects a `@starting-style` alias (`validator.ts:93-94`, `:122`), pending this decision. The evidence is in FINDINGS, "`@starting-style`" (reworked in #36).

A starting value has the same specificity as the plain rule. It works only if it comes after every other rule for the same property. A later breakpoint rule overrides it, and then the element has nothing to transition from.

The scratchpad builds:

- **StyleX** has no docs for it, but accepts it. It gives the rule priority 6000, so it sorts after everything, and adds a `:not(#\#)` boost, so it beats everything whatever the order.
- **Panda** emits a top-level `_starting` last of all.
- **Panda** writes `md: { _starting: … }` inside the `md` block, where a wider breakpoint can still override it.

**Decision: `atRuleAliases` accepts it.**
- The alternative was keeping #35's error, and developers would then write enter transitions in hand-written CSS, outside the atomic classes.
- `"@starting": "@starting-style"` is a valid alias value, since it has no prelude. #37 removes #35's error, adds `starting-style` to the at-rules an alias can be (`aliasAtRules`, `validator.ts:91`), and lets `@starting-style` skip the "needs a condition" check.

**How it sorts:**

| Option | For | Against |
|---|---|---|
| **The engine always sorts starting-style rules after every other alias rule** (chosen) | The developer can't get it wrong, and the alias can go anywhere in the list. Matches StyleX, and Panda's top-level `_starting`. | One special case in the sort. |
| A build check that the starting-style alias is listed last | No sort change. | A rule the developer must know, which the engine could have applied for them. |

**Decision:** the engine sorts it last, as part of #37.

- A rule that has a starting-style alias sorts after every rule that has none.
- Among those rules, section 10 applies to their other aliases.
- `"@md": { "@starting": … }` and `"&:popover-open": { "@starting": … }` work once #37 builds nesting.

**Sorting last isn't enough on its own.** The sort only decides ties, and a pseudo-state rule has higher specificity than a top-level starting value. In this popover, the `:popover-open` rule (0,2,0) beats the starting rule (0,1,0), so the popover appears at full opacity with no fade, and nothing reports an error:

```ts
css({
  opacity: 0,
  transition: "opacity 200ms, display 200ms allow-discrete",
  "&:popover-open": { opacity: 1 },
  "@starting": { opacity: 0 },
})
```

| Option | For | Against |
|---|---|---|
| README caveat only: write `@starting` inside the same selector | No engine change. | The failure stays silent. A developer finds it only in the README or by noticing the missing fade. |
| A build check for a top-level `@starting` property that a pseudo-state key also sets | Catches the common case. | Misses a conflict split across two `css()` arguments, which merge at runtime. |
| **Add `:not(#\#)` to every starting-style selector** (chosen; StyleX does the same) | Every element without `id="#"` matches `:not(#\#)`, so the rule matches the same elements, and it gains an ID's specificity: (0,1,0) becomes (1,1,0). A starting value then beats every rule made of classes and pseudo-classes. A nested starting value still beats a top-level one: (1,2,0) against (1,1,0). | One more special case when #37 writes the CSS, and a longer selector in DevTools. |

**Decision (added after the walkthrough, 25 Nov 2026):** the engine adds `:not(#\#)` to the selector of every rule under a starting-style alias, as part of #37. A starting-style rule applies only when the element first gets its styles, so a starting value that always wins at that moment is what `@starting-style` means. The sort-last rule stays as the tiebreak between two starting values with the same specificity.

```css
@starting-style { .\@starting__opacity_0:not(#\#) { opacity: 0 } }
```

**Follow-up:**

- Add `"@starting": "@starting-style"` to the theme template's example aliases, with a comment on #18.
- In the README, add the caveat that a starting value needs a `transition` on the same element, and say that a starting value always wins, with a nested one winning over a top-level one.

### 12. Verdicts for approval

Every proposed verdict in FINDINGS. "Covered by" means the issue that already builds it, with no new issue. An **add** without that note gets its own issue after approval. Each such issue is blocked by #37 when it uses conditions.

| # | Group | Feature | Proposed verdict | Follow-up | Maintainer decision |
|---|---|---|---|---|---|
| 1 | At-rules | Reduced motion | Add | Covered by #35 (alias in the template) | Approved: add, covered by #35 |
| 2 | At-rules | Color scheme | Add; prefer color tokens | Covered by #35 | Approved: add, covered by #35 |
| 3 | At-rules | Hover / pointer | Add | Covered by #35 | Approved: add, covered by #35 |
| 4 | At-rules | Print | Add | Covered by #35 | Approved: add, covered by #35 |
| 5 | At-rules | Range syntax | Add | Covered by #35 (done) | Approved: add, covered by #35 |
| 6 | At-rules | `@container` | Add (caveat: needs a container on an ancestor) | Covered by #35 | Approved: add, covered by #35 |
| 7 | At-rules | `@supports` | Add | Covered by #35 | Approved: add, covered by #35 |
| 8 | At-rules | `@starting-style` | Add; the engine sorts it last (section 11) | Small change to #35's validator and sort, plus a template alias (#18 comment). Its own issue, or part of #37 | Approved: add, part of #37. Added after the walkthrough: every starting-style selector gets `:not(#\#)`, so a top-level starting value beats a pseudo-state rule (section 11) |
| 9 | At-rules | `@scope` | Handle in global CSS | None | Approved: handle in global CSS |
| 10 | At-rules | `@property` | Handle in global CSS | None | Approved: handle in global CSS |
| 11 | At-rules | Keyframes next to a component | Skip | None | Approved: skip |
| 12 | At-rules | Nested and stacked at-rules | Add; last-listed alias, then condition count; aliases in `atRuleAliases` order in the class name (section 10) | Covered by #37 (acceptance criteria added after approval) | Approved: add, covered by #37, but sorted by the **outer** alias (Panda's approach), not the recommendation. Class names list aliases in the order written; #37 adds a README Roadmap note that the design may be revisited |
| 13 | Selectors | Chained pseudo-classes | Add | Covered by #37 | Approved: add, covered by #37 |
| 14 | Selectors | Pseudo-states inside breakpoints | Add | Covered by #35 + #37 | Approved: add, covered by #35 + #37 |
| 15 | Selectors | Ancestor and sibling conditions | Add with `&` selectors; skip `group` / `peer` / `when` APIs | Covered by #37 | Approved: plain & selectors, covered by #37; skip group/peer/when helpers |
| 16 | Selectors | Nesting (`&`, flat vs nested) | Add, including the `:is()` fix for a selector-list parent | Covered by #37 | Approved: add, covered by #37, including the `:is()` fix |
| 17 | Values | Custom property keys | Add | **Own issue** | Approved: add, own issue (type `--` keys and fix the camelCase rename) |
| 18 | Values | Value fallbacks (arrays) | Skip; use a `@supports` alias | None | Changed: add, own issue, as a `firstThatWorks()` function (the name StyleX and Panda use). The preferred value comes first and each later argument is a fallback: `minHeight: firstThatWorks("100dvh", "100vh")` writes one class with both declarations, reversed into CSS order (`min-height: 100vh; min-height: 100dvh`). Theme tokens can hold the same call (`sizes.screenHeight`). A plain array stays an error, so `padding: [a, b]` can't silently become a fallback. The class keeps the call (`minHeight_[firstThatWorks(100dvh,_100vh)]`) so it can't collide with a comma value such as `fontFamily: "Inter, Arial"`. The issue adds a README section with examples of both (decided after the walkthrough; the first decision was an array in CSS order) |
| 19 | Values | `!important` | Skip | None | Approved: skip; keep the validator error and add the reason to its message ("`css()` already makes the last argument win") |
| 20 | Values | `defineVars` / `createTheme` | Skip a new API; keep `colorModes` | None | Approved: skip; keep `colorModes` (subtree themes and `@property` in global CSS) |
| 21 | Values | Recipes (backops-solidjs#20) | Skip | Findings comment on backops-solidjs#20 | Approved: skip; comment the findings on backops-solidjs#20 and re-scope it as a docs issue for a README "Variants" section (lookup objects, `Button` as the example) |
| 22 | Values | Dynamic values (backops-solidjs#24) | Skip; close backops-solidjs#24 | Close backops-solidjs#24 | Approved: skip; comment the findings on backops-solidjs#24 and close it |
| 23 | Values | Class names from values | Skip `boxShadow` reordering; add a value collision check | **Own issue** (collision check) | Changed: a lossless class-name encoding instead of the collision check, part of #37. A space becomes `_`, a literal `\` becomes `\\` and a literal `_` becomes `\_` (Tailwind style); whitespace runs collapse except inside quoted strings, where a non-space whitespace character fails the build (section 8). Different values can't share a class. The duplicate-class check stays as a safety net, widened to the whole rule (section 8, PRD story 34); with this encoding it shouldn't fire. The token lookup collapses whitespace first, so a hand-written copy of a theme shadow gets the token name. No `boxShadow` reordering. The template comment is reworded (#18 comment) |

The open questions from "Alias nesting notes" have these verdicts:

| # | Question | Proposed answer | Maintainer decision |
|---|---|---|---|
| Q1 | Stacked alias sort | Last-listed alias, then condition count (section 10) | Approved: outer alias (the alias written outside) |
| Q2 | Alias with a `&` chain inside | Aliases first, then the chain rules (section 7) | Approved: aliases first (outer alias), then the chain rules |
| Q3 | Stacked alias class name | Aliases in `atRuleAliases` order (section 10) | Approved: aliases in the order written (follows the outer-alias sort, so swapped nesting gives two classes) |
| Q4 | Aliases in base styles | Add, own issue after #37 (section 2) | Approved: add, own issue after #37 |
| Q5 | Depth limit | None (section 10) | Approved: no limit |
| Q6 | Global reduced-motion rule | Keep, narrow to animations later (section 9) | Changed: narrow now, own issue. Drop the transition lines from the preflight rule and add `@reducedMotion` styles to the Design Engine Components in the same change (template change, #18 comment). The README Roadmap note then says to write `@reducedMotion` at the outer level |

The decisions in sections 1–11, for the same column:

| Section | Decision | Recommendation | Maintainer decision |
|---|---|---|---|
| 1 | Condition syntax | Confirm `&` nesting | Approved: native `&` nesting at any depth; flat and nested forms make one class; ancestor and sibling conditions are plain `&` selectors. #37 fixes a selector-list parent in base styles to resolve `&` as `:is(…)`. **Amended in #37 planning (section 14, A1):** the `:is()` rule covers any parent that isn't a single compound selector, in base styles and `css()` alike |
| 2 | Base-style syntax | Confirm | Approved: base styles keep `&` nesting; aliases in base styles are Q4's own issue |
| 3 | Bare-key error | Confirm, with the alias-under-pseudo-element narrowing | Changed: confirm, no narrowing. Any key under a pseudo-element is a build error, aliases included; the message says to write `"@md": { "&::placeholder": … }`. Native CSS ignores an at-rule nested in a pseudo-element (MDN, "& nesting selector > Cannot represent pseudo-elements"), so the narrowing's key order would do nothing in a real stylesheet. Correct the FINDINGS "Pseudo-elements end the chain" note. **Amended in #37 planning (section 14, A3):** the alias part is reversed. CSS Nesting §5 says nested declarations match the parent's pseudo-elements, so an alias under a pseudo-element is allowed; only a selector key under one is an error |
| 4 | Key typing | Option 2, own mapped type | Approved: Option 2 in its own mapped type, with a type test that `"&:hover"` is offered |
| 5 | Merge resolution | Confirm | Approved: merge per resolved selector, at-rules and property; the last argument wins; the flat and nested forms of one condition share one class. Under row 10 (aliases in the order written) `"@md": { "@reducedMotion": … }` and `"@reducedMotion": { "@md": … }` are two keys and two classes that don't override each other (section 5 corrected). The README and #37 add a per-selector merge note: a conditional `css()` argument such as `isDisabled && { color: "gray" }` doesn't remove the `&:hover` rule (unlike StyleX); to drop it, write `!isDisabled && { "&:hover": … }` |
| 6 | Pseudo-state order | To be researched | Approved: an ordered list in `mappings.ts`, extended to every pseudo-state, based on Panda 2.6.0's order with `:disabled` last; form and validation states before interaction states; `:is()`/`:where()` rank by their argument, `:not()` first, `:has()` fixed in group 1. The full list and the README notes are in section 6 |
| 7 | Chain rule order | (a): top-level pseudos, then condition count, then selector text; same condition in two orders stays two classes | Approved: option (a). A chain ranks by its highest-listed pseudo in the section 6 list, then by condition count, then shorthands before longhands (as today), then by resolved selector text. Rule 1 updated to match section 6 (section 7). Same condition in two orders (`&:hover:focus`, `&:focus:hover`) stays two classes, with no warning |
| 8 | Class-name format | Format 1 | Changed: neither Format 1 nor 2. The condition path in the order written, built by the steps and table in section 8, then `{prop}_{value}`, keeping every character of the key (`@`, `:`, `::`, `&`, brackets), including the leading `&`. Selectors use row 23's encoding, and the duplicate-class check stays as a safety net. Two forms of one CSS rule can give two classes, so the stylesheet can carry a duplicate rule; accepted so the class mirrors the code. No hash |
| 9 | `atRuleAliases` | Confirm; width check stays `@media` only | Approved as #35 built it: alias keys only, alias order wins, width-order check for single min-width `@media` aliases only, no container check. Reduced-motion rule per Q6 |
| 10 | Nested aliases | Last-listed alias, then condition count; `atRuleAliases` order in the class name; no depth limit | Changed: outer alias sort (Panda's approach); same outer alias: the plain parent first, then the next alias by `atRuleAliases` position (tie rule, with README examples); aliases in the order written in the class name; no depth limit (see row 12, Q1, Q3, Q5) |
| 11 | `@starting-style` | Accept; the engine sorts it last | Approved: accept; the engine sorts it last, part of #37 (row 8). Added after the walkthrough: the engine adds `:not(#\#)` to every starting-style selector, as StyleX does |

### 13. After approval

This ADR now records every decision, and its status is `accepted`. Steps 1–5 are done; step 6 happens in later issues.

1. **FINDINGS** (done in #36).
   - Update the verdicts that changed: rows 18 and 23, Q6, and the nested-alias rows.
   - Correct "Pseudo-elements end the chain" (section 3).
   - Add the pseudo-state order research to "Ordering notes for the ADR" (section 6).
   - Mark the "Sample class-name lengths" formats as superseded by section 8.
2. **#37's acceptance criteria** (done; the #37 body was rewritten) get:
   - nested aliases with the outer-alias sort, removing #35's nested-alias error and the matching type restriction (`types.ts:28-32`), plus unit tests and a playground demo (section 10);
   - `@starting-style` sorted last, with `:not(#\#)` on its selectors (section 11);
   - the `:is()` fix for a selector-list parent (section 1);
   - the class-name format and the lossless encoding (section 8, row 23), the token lookup that collapses whitespace first, and the reworded `boxShadow` template comment;
   - Option 2 with its type test (section 4);
   - the pseudo-element error with no narrowing (section 3);
   - the extended pseudo-state list (section 6);
   - README sections on changing a winner and on per-selector merging (sections 5, 6), a "How nested aliases sort" section with the tie-rule examples, and the Roadmap note (section 10).
3. **New issues** (done), each blocked by #37 when it uses conditions:
   - #38: custom property keys (row 17);
   - #39: value fallbacks with `firstThatWorks()` (row 18);
   - #40: aliases in base styles (Q4);
   - #41: narrowing the global reduced-motion rule, with `@reducedMotion` styles in the Design Engine Components (Q6);
   - #42: the `!important` error message reword (row 19; not blocked).
4. **Existing issues** (done): the findings are commented on backops-solidjs#20, which is re-scoped as a README "Variants" docs issue (row 21), and on backops-solidjs#24, which is closed as not planned (row 22). The outdated class-name wording in #29 is rewritten to match section 8, and #33 and #36 have a "Superseded" note.
5. **#18 comments** for each template change. The keyframes/animations reorder in the theme template is posted. The `@starting` alias and the `boxShadow` comment are posted by #37, and the reduced-motion rule by #41, when those issues change the templates (each lists it in its acceptance criteria).
6. Remove the #36 links from #35's errors as their features are built (`validator.ts:93-94`, `builder.ts:142-143`). Listed in #37.

### 14. Amendments (#37 planning, 27 Nov 2026)

Planning #37 against the current CSS specs found places where the decisions above didn't match native CSS. The maintainer's rule for these: match native CSS as closely as possible, and where native CSS fails silently, be stricter with a build error that suggests a fix. Each amended section links here.

**A1. The `:is()` rule covers every parent that isn't a single compound selector** (amends section 1 and row 1).
- Native CSS: `&` behaves as `:is(<parent>)` (CSS Nesting §4). For a complex parent this differs from pasting the text: `.a .b { .x & {} }` matches `.x :is(.a .b)`, not `.x .a .b`.
- Decision: the engine writes `:is(<parent>)`, and writes the plain text only when the parent is a single compound selector. The rule is the same for base styles and `css()`. Examples: `"h1, h2": { "& span": … }` → `:is(h1, h2) span`; `"label:hover &": { ".dark &": … }` → `.dark :is(label:hover .c)`; `"&:hover, &:focus-visible": { "& svg": … }` → `:is(.c:hover, .c:focus-visible) svg`.
- `:is()` takes the highest specificity in its list. The README says so.

**A2. List keys in `css()`** (amends section 6).
- Native CSS allows a nested selector list. The engine supports it: `"&:hover, &:focus-visible": { … }` emits `.c:hover, .c:focus-visible` at the top level.
- Every item must contain `&`, or the build fails.
- A list ranks like `:is()`: by its highest-listed pseudo.

**A3. Pseudo-elements** (amends section 3 and row 3).
- **An alias under a pseudo-element is allowed.** CSS Nesting §5: a nested declarations rule "matches the exact same elements and pseudo-elements as its parent style rule". MDN's "Cannot represent pseudo-elements" note covers `&` itself, and its at-rule wording predates this. `"&::placeholder": { "@md": … }` makes the same rule as `"@md": { "&::placeholder": … }`, and the two merge as one key.
- **A selector key under a pseudo-element is a build error**, because `&` can't represent a pseudo-element (§4) and the browser would match nothing. The message suggests `"&:hover::before"`, or a flat chain such as `"&::part(tab):hover"`.
- **A list key with a pseudo-element item and a nested selector key is a build error**, with the fix "split the list".
- **A flat `"&::before:hover"` is allowed.** Selectors 4 §3.6.3 allows user-action pseudo-classes after a pseudo-element. It means "the hovered `::before`", which differs from `"&:hover::before"` ("the `::before` of the hovered element"). The README explains the difference.

**A4. Unknown-pseudo check** (adds detail to PRD story 13 and section 4). The build checks every resolved selector, atomic and base:
- Known names come from mdn-data's `css/selectors.json` plus every name in the section 6 list. `mdn-data` becomes a direct dependency of `@thega/design-engine`.
- The legacy single-colon pseudo-elements (`:before`, `:after`, `:first-line`, `:first-letter`) fail the build with the fix "write `&::before`". Browsers still accept them, but the engine wants one spelling, and the generated keys leave them out of autocomplete.
- Vendor-prefixed names (`-webkit-`, `-moz-`, `-ms-`) pass without a check, so `::-webkit-scrollbar` works.
- **A list that mixes vendors fails the build.** In a plain selector list, one unknown item drops the whole rule, so `"&::-webkit-x, &::-moz-x"` would style nothing in any browser. If an item has a vendor-prefixed pseudo and another item lacks that prefix, the build fails and suggests separate keys, or `&:is(…)` for pseudo-classes. Prefixed pseudos inside `:is()` or `:where()` don't count, because those lists are forgiving; those inside `:not()` or `:has()` do.

**A5. Rule order details** (amends section 7).
- The condition count is the number of simple selectors other than the atomic class, at the top level only.
- The CSS uses the normalized value (whitespace runs collapsed, ends trimmed), and the duplicate-class check compares normalized values.

**A6. README "Changing a winner"** (amends section 6's README note). It leads with the one rule a developer needs: to make a rule win, make it more specific (nest it, and not inside `:where()`). Then it lists what happens on an exact tie: groups, then the section 6 list, then more conditions, then shorthands before longhands, then the selector text. It ends: if you rely on the last three steps, make the rule more specific instead. The "Merging and overrides" section says to merge with `css(a, b)`, never by joining two `css()` strings.

### 15. Amendment (#40, 3 Dec 2026)

**A7. The section 11 boost covers base styles too.** A base starting-style rule gets `:not(#\#)` at the end of each selector in its list, before any pseudo-element, as an atomic one does after its class. Without it, a more specific base rule such as `"dialog[open]"` beats a starting value on `"dialog"` and nothing animates. With it, `dialog` (0,0,1) becomes `dialog:not(#\#)` (1,0,1). Base starting-style rules also sort last in `@layer base`, as section 11 says.

```css
@starting-style{dialog:not(#\#){opacity:0}}
```

## Considered options

The options for each decision are in its section above. In short:

- **Condition syntax:** native `&` nesting (chosen in #29), flat compound keys, or nested objects without `&`.
- **Key typing:** Option 1 (pattern only) or Option 2 (pattern plus generated `&:` keys). Option 2 chosen.
- **Pseudo-state order:** an ordered list (chosen) or number priorities; Panda's order (chosen, with `:disabled` last) or StyleX's.
- **Chain order:** (a) the order list with a ranking rule (chosen), or (b) specificity only with a tiebreak.
- **Class names:** #33's Format 1 or Format 2, both replaced by the key as written with a lossless encoding.
- **Nested aliases:** outer alias (chosen), innermost alias, last-listed alias then condition count, or more conditions win. For the class name: the order written (chosen) or `atRuleAliases` order.
- **`@starting-style`:** reject, accept with an engine sort (chosen), or accept with a "listed last" build check. Against pseudo-state rules: a README caveat, a build check, or `:not(#\#)` on every starting-style selector (chosen).

## Consequences

- **Fewer types and faster checks.** Option 2 cuts the backoffice frontend's type check from about 31 s to about 5 s, and editor completion from about 5 s to under 100 ms.
- **The code decides which condition wins in a few places.** A later pseudo in the list wins, a later alias in `atRuleAliases` wins, and a starting value always comes last and always wins (`:not(#\#)`). For stacked aliases, the alias written outside decides, so a developer who wants `@reducedMotion` to win writes it outside.
- **Every pseudo-state class name changes once.** `:hover__…` becomes `&:hover__…`, and whitespace in a key becomes `_`, not `-`. Nothing is published yet, so only #37's tests and the README change.
- **Readable class names stay, and grow with nesting.** The long sample is 79 characters. A class mirrors the key as written, so the same rule nested two ways can appear twice in the stylesheet.
- **#37 gets bigger.** It builds nesting, the chain sort, nested aliases, `@starting-style`, the new class names and the bare-key migration in one change, so the build never breaks between steps.
- **#35's errors keep pointing at #36** until #37 builds the features they reject.
