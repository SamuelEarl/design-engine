# CSS Challenges & (Possible) Solutions

_I might add this to the README file. Or maybe I will reference it in the README so these notes don't accidentally get overwritten._

## What are the problems with working with CSS on large-scale project?

_This is an AI generated response to the above question. This question and each answer will need more research to really address the issues with using CSS at scale._

Most CSS problems at scale come from three properties of the language: 

1. It has one global namespace.
2. Behavior depends on cascade order and specificity.
3. The browser ignores anything it doesn't understand (i.e. silent failure).

Each CSS framework differs in which of those issues it addresses and how it fixes those issues.

The core problems:

**1. Global namespace and collisions**

Any class name can affect any element. Two teams, two bundles or two library versions can emit `.button` with different rules, and one silently wins. Scoped class names (CSS modules) or content-derived atomic names (StyleX, Panda) fix most of this. Library authors also need a `prefix` for the rest.

**2. Cascade, specificity and source order**

Which rule wins depends on selector weight and load order, and load order shifts when you code-split or reorder imports. The usual symptom is overrides that work in dev and break in production, or `!important` creeping in. Fixes include deterministic merging (StyleX, Panda sorting by property breadth) and `@layer` for explicit precedence.

**3. Dead code you can't safely delete**

Nothing tells you a rule is unused, because selectors can match elements anywhere and classes can be built from strings. Teams stop deleting old CSS styles for fear of accidentally breaking something and the stylesheet grows forever. Atomic CSS removes most of this by construction, since only used styles are emitted. But unused tokens, recipe variants and utilities still pile up, and you still need to know what's safe to remove from a shared system.

**4. Silent failure**

It has several distinct forms:

* A typo'd property or invalid value is dropped by the browser with no error.
* A misspelled class name matches nothing.
* A reference to a deleted design token becomes a literal value or nothing.
* With build-time extraction tools, a style the compiler can't read statically emits a class name with no CSS behind it.

Each form needs a different safeguard: types, a linter, or compiler diagnostics.

**5. Design token drift**

Raw values like `#EA8433` and `13px` spread through the codebase, and a rebrand becomes a search-and-replace. You need tokens that are enforced, not just available, plus semantic names so components say `surface`, not `gray.50`.

**6. Cross-component composition**

A reusable component needs to let consumers override some styles but not others. Plain CSS handles this by source-order accident. Better tools provide merge rules or typed style props that restrict what can be overridden.

**7. Runtime cost and SSR**

Runtime CSS-in-JS adds JavaScript weight, style injection work and server-rendering complexity. Build-time extraction avoids these and imposes the static-analysis limits described above.

**8. Distribution**

A library has to ship its CSS and keep it working in apps with different toolchains, existing global CSS, and possibly two versions of the library on one page.


## One Unified Language: The Case for CSS-in-TypeScript

Mobile and desktop development frameworks use the same language for content, application logic, and component styling. It makes a lot of sense to use the same language features and behaviors for all three responsibilities. But the web uses three separate lanuages for those responsibilities. JSX frameworks, like Solid and React, have been able to combine the content and application logic under one language, but that still leaves component styling to be handled by CSS and all of the challenges that it brings.

TODO: Read this article:

[A Unified Styling Language](https://medium.com/seek-blog/a-unified-styling-language-d0c208de2660)

---

TODO: Clean up the following notes, which describe reasons for using a framework like Panda CSS to handle styling:

* The UI uses Panda CSS for styling, which uses many concepts that are similar to mobile and desktop development frameworks. These concepts help to mitigate the challenges of styling on the web with CSS. For example:
    * One unified language (TypeScript) is used for both application logic and component styling.
        * This provides typed styles.
            * NOTE: You can set these configs for Panda to improve type-checking: `strictTokens: true`, and optionally `strictPropertyValues: true`. See https://panda-css.com/docs/styling/writing-styles#type-safety.
        * This ensures loud failures (when you enable to lint and strict settings) rather than silent failures (e.g. misspelled names and tokens are caught during build-time).
            * NOTE: Apparently you have to configure it to do this. Panda gives you tools for loudness, but the defaults are quiet, and its own docs describe silent failures:
                * The linting page says an unresolved token like `red.1000` is skipped by the compiler, so you find out in the browser. The lint rule `no-invalid-token-paths` exists for this.
                * A nested selector without `&` is silently ignored unless the `no-invalid-nesting` lint rule is on.
                * A value Panda can't read at build time, like `color: props.color`, produces no CSS. The `panda_call_unextractable` warning that would flag it is turned off when `jsxFramework` is set. So you may not want to set `jsxFramework`.
                * Diagnostics are warnings by default. Warnings don't change the exit code, and the Vite plugin reports everything as a warning and never fails the build. I think you can configure `validation: "error"` in the config, and `panda check --max-warnings 0` in your CI pipeline to fail the build.
        * Enforceable theming features help to maintain theme consistency throughout a project rather than introduce token drift.
            * NOTE: To enforce design system best practices, you can use `@pandacss/eslint-plugin` with the recommended config, plus any opt-in rules you care about, such as widening `prefer-token` beyond colors.
    * Styles are applied directly to the element instead of contained in a separate file. 
        * This can help to organize your styles and tie them to the elements they are supposed to style.
        * This avoids orphaned styles.
            * NOTE: Dead code still remains, but there is tooling that can find dead code, which is why `panda analyze` exists.
                * Every token ships by default, but you can configure `optimize: { removeUnusedTokens, removeUnusedKeyframes }` to remove dead code.
                * `cva` emits every variant, even unused ones.
                * `staticCss` generates styles unconditionally.
                * A dead component still emits CSS if its file is in `include`.
                * Unused recipes, utilities and patterns stay in your config.            
                * The Panda CSS docs say a design system author should run `panda analyze` in every consuming app before removing anything. You can also configure `panda analyze` in your CI pipeline.
    * A build step minimizes the amount of CSS that is shipped.
        * Each property and value is compiled into a shared atomic class. If you write `css({ color: "white" })` in two different files, then Panda only generates one shared class. Your CSS scales with how many distinct styles you use, not with how many components you have.
        * Atomic classes are global class names in a global stylesheet. They avoid conflicts because the same class always means the same declaration.


## Scoped Styles vs Atomic Styles

How do scoped CSS and atomic classes differ in how they address specificity and cascading issues, which often lead to unwanted style conflicts and overrides?

_(NOTE: Scoped styles is referring to the way that CSS Modules, Svelte, and Vue scope styles with hashes, not the way the CSS `@scope` at-rule works.)_

### Specificity, Source Order, and Isolation

CSS styles that are placed later in a stylesheet are _not_ considered to be more specific than styles placed earlier. Specificity and source order are two completely separate mechanisms in the CSS specificity algorithm.

* **Specificity** is determined by the types of selectors used (such as element selectors, class selectors, ID selectors, or inline styles), regardless of where they appear in the file. A highly specific rule placed at the very beginning of a stylesheet will still override a generic type selector placed at the very end. (The CSS specificity algorithm can be pretty complex, obscure, and indeterministic.)
* **Source order (the cascade)** only acts as a tie-breaker. If two conflicting rules target the same element and have the exact same specificity, the rule that appears later in the stylesheet (or in a subsequently loaded stylesheet) takes precedence.
* **Isolation** is what CSS Modules use to make class names unique, which helps to prevent overriding styles. Hashed class names have the same specificity weight as a regular element selector, but the class is unique which is what isolates the selector to a unique class and prevents style conflicts. CSS Modules solve style conflicts by isolating scopes, not by increasing specificity weight. For example, if you have a hashed class name of `.Button_button__x5j2l`, then it only exists on your specific button component. So a global `.button` class written elsewhere in the app won't override it. This is simply because the class names don't match, not because the module's style is more specific.

### Scoped Styles

In plain CSS, the source order where styles appear in the stylesheet matters because later styles can override earlier styles if they have the same specificity. With scoped/hashed CSS classes the source order doesn't matter because all the classes are hashed and unique.

Scoped styles (like those used in CSS Modules) work by hashing each class name based on the filepath of the CSS file, which keeps the class names unique and helps to prevent name collisions and style conflicts (i.e. where earlier styles can override later styles or later styles override earlier styles).

Each hashed class is injected into a stylesheet along with all the style properties that are defined within that class. The unique class name associates a unique HTML element with a unique CSS class and the styles are only applied to that element, which is how style conflicts are prevented. For example:

```jsx
// Solid.js component
import styles from "./Button.module.css";

export default function Button() {
  return (
    <button class={styles.submitButton}>
      Submit
    </button>
  );
}
```

```css
/* CSS Module */
.submitButton {
  background-color: #007bff;
  color: white;
  padding: 10px 20px;
  border: none;
}
```

```html
<!-- Generated HTML -->
<button class="Button_submitButton__a1b2c">
  Submit
</button>
```

```css
/* Generated CSS */
.Button_submitButton__a1b2c {
  background-color: #007bff;
  color: white;
  padding: 10px 20px;
  border: none;
}
```

### Atomic Classes

If you are used to scoped styles, then the mental model of atomic classes might feel a little backwards at first.

With CSS Modules, a hashed class name is created based on the file path of the `.css` file, that class name is assigned to both generated CSS class and the generated HTML element, and all the hashed classes are injected into your stylesheet(s).

With atomic CSS classes, a bunch of unique, single-property classes are generated and injected into your stylesheet(s). Each class is based on the CSS property/value pairs in your project. Take the following CSS rule as an example:

```css
.input {
  border-width: 1px;
  border-style: solid;
  border-color: var(--slate-200);
  border-radius: 5px;
}
```

That CSS would actually look like this in TypeScript:

```ts
{
  base: {
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.slate[200],
    borderRadius: "5px",
  }
}
```

That would generate the following atomic CSS classes:

```css
.borderWidth_borders-borderWidth{border-width:1px}
.borderStyle_borders-borderStyle{border-style:solid}
.borderColor_slate-200{border-color:oklch(0.929 0.013 255.508)}
.borderRadius_borders-borderRadius{border-radius:5px}
```

Thousands of these types of single-property classes (aka atomic classes) are injected into your stylesheet and only the classes that are associated with your element are applied to your element.

One of the nice benefits of atomic classes is that at a certain point, once you have enough classes in your stylesheet, the number of classes in your stylesheet will not grow any larger. New HTML elements will inherit classes that already exist in your CSS. So the size of your stylesheets plateus once your project grows large enough.

With atomic classes, the issues related to style conflicts and unwanted style overrides are handled like this: 

* **Isolation:** The class names are not hashed, so isolation does not apply to atomic classes.
* **Specificity:** The CSS specificity rules can be unpredictable. To eliminate obscure and unpredictable specificity rules, atomic classes are all at the same specificity level. So only source order matters with atomic classes.
* **Source order:** What do you do when you want to override styles and all you have is the source order to work with? (Keep in mind that you don't control the order in which styles are injected into the stylesheets.) You can rely on JavaScript object merging rules to remove any keys of a style object that have overriding keys from a second style object (or third style object, etc). This ensures that a unique set of keys from your style objects are applied to the element, which means that only a unique set of CSS classes will be applied to the element. That means that there are no style conflicts because the unique set of classes that are applied to an element ensures that there are no style conflicts.
