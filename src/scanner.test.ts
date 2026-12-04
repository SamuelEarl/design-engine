// @vitest-environment node
import { describe, expect, it } from "vitest";
import { firstThatWorks, isFirstThatWorks } from "./first-that-works.js";
import { scanFile } from "./scanner.js";
import type { ScanInput } from "./scanner.js";

// A small theme whose values differ from the app theme, so a test shows the value came from the theme.
const theme = {
  colors: { ink: "oklch(0.2 0 0)", paper: "oklch(0.98 0 0)" },
  sizes: { 1: "0.25rem", 2: "0.5rem", "4.5": "1.125rem" },
};

const modules: ScanInput["modules"] = {
  "src/design-engine/index.ts": { theme },
};

// Resolves "@/" to "src/" and adds ".ts", which covers every import in these tests. Package imports resolve to
// nothing.
function resolveImport(specifier: string): string | undefined {
  if (specifier === "@/design-engine") return "src/design-engine/index.ts";
  if (specifier.startsWith("@/")) return `src/${specifier.slice(2)}.ts`;
  return undefined;
}

// The app's theme file, as resolveImport returns it.
const themeFile = "src/design-engine/styles/theme.ts";

function scan(source: string, input: Partial<ScanInput> = {}) {
  return scanFile({ source, file: "src/Test.tsx", modules, resolveImport, themeFile, ...input });
}

// The style objects a scan found, without their positions.
function stylesOf(source: string, input: Partial<ScanInput> = {}): unknown[] {
  const { styles, errors } = scan(source, input);
  expect(errors).toEqual([]);
  return styles.map(({ style }) => style);
}

describe("scanFile", () => {
  it("returns a literal style object in a css() call with its file and line", () => {
    const source = [
      "import { css } from \"@/design-engine\";",
      "",
      "export const Box = () => <div class={css({ color: \"red\", \"&:hover\": { color: \"blue\" } })} />;",
    ].join("\n");

    expect(scan(source)).toEqual({
      styles: [{ style: { color: "red", "&:hover": { color: "blue" } }, line: 3, column: 42 }],
      errors: [],
    });
  });

  describe("branches and lookups", () => {
    it("generates both branches of a ternary and the right side of &&, in arguments and in values", () => {
      const source = `
        css(
          props.big ? { fontSize: "2rem" } : { fontSize: "1rem" },
          props.hollow && { backgroundColor: "transparent" },
          { color: props.on ? "red" : "blue", "&:hover": props.on && { color: "green" } },
        );
      `;

      expect(stylesOf(source)).toEqual([
        { fontSize: "2rem" },
        { fontSize: "1rem" },
        { backgroundColor: "transparent" },
        { color: "red", "&:hover": { color: "green" } },
        { color: "blue" },
      ]);
    });

    it("generates every key of a lookup whose key is only known at runtime", () => {
      const source = `
        css(
          { primary: { color: "black" }, secondary: { color: "white" } }[props.variant],
          { padding: { sm: "4px", md: "8px" }[props.size ?? "md"] },
        );
      `;

      expect(stylesOf(source)).toEqual([
        { color: "black" },
        { color: "white" },
        { padding: "4px" },
        { padding: "8px" },
      ]);
    });

    it("generates only the key named by a literal key or a property access", () => {
      const source = `
        css(
          { primary: { color: "black" }, secondary: { color: "white" } }["secondary"],
          { primary: { color: "black" }, secondary: { color: "white" } }.primary,
        );
      `;

      expect(stylesOf(source)).toEqual([{ color: "white" }, { color: "black" }]);
    });
  });

  describe("same-file consts", () => {
    it("generates a const style object and every key of a const lookup", () => {
      const source = `
        import { css } from "@/design-engine";

        const btnBaseStyles = { display: "flex" } satisfies StyleObject;
        const btnStyles = {
          primary: { color: "black" },
          secondary: { color: "white" },
        };

        export function Button(props: { variant: keyof typeof btnStyles; hollow?: boolean }) {
          const gap = "4px";
          return <button class={css(btnBaseStyles, btnStyles[props.variant], { gap })} />;
        }
      `;

      expect(stylesOf(source)).toEqual([
        { display: "flex" },
        { color: "black" },
        { color: "white" },
        { gap: "4px" },
      ]);
    });

    // Button picks its variant this way, so a call as a key must generate every key instead of failing the build.
    it("generates every key of a lookup whose key is a call, such as variant()", () => {
      const source = `
        import { css } from "@/design-engine";

        const btnStyles = {
          primary: { color: "black" },
          secondary: { color: "white" },
        };
        const hollowStyles = {
          primary: { backgroundColor: "transparent" },
          secondary: { backgroundColor: "white" },
        };

        export function Button(props: { variant?: keyof typeof btnStyles; hollow?: boolean }) {
          const variant = () => props.variant ?? "primary";
          return <button class={css(btnStyles[variant()], props.hollow && hollowStyles[variant()])} />;
        }
      `;

      expect(stylesOf(source)).toEqual([
        { color: "black" },
        { color: "white" },
        { backgroundColor: "transparent" },
        { backgroundColor: "white" },
      ]);
    });

    it("resolves a const declared by destructuring", () => {
      const source = `
        const palette = { colors: { ink: "black" } };
        const { colors } = palette;
        css({ color: colors.ink });
      `;

      expect(stylesOf(source)).toEqual([{ color: "black" }]);
    });

    it("merges a spread const into an object literal, with later keys winning", () => {
      const source = `
        const base = { color: "black", display: "flex" };
        css({ ...base, color: "white" });
      `;

      expect(stylesOf(source)).toEqual([{ color: "white", display: "flex" }]);
    });
  });

  describe("imports", () => {
    it("resolves theme references to the real theme values", () => {
      const source = `
        import { css, theme } from "@/design-engine";
        const { colors } = theme;
        css({ color: colors.ink, padding: theme.sizes[2], fontSize: theme.sizes["4.5"] });
      `;

      expect(stylesOf(source)).toEqual([{ color: "oklch(0.2 0 0)", padding: "0.5rem", fontSize: "1.125rem" }]);
    });

    it("keeps theme values that a helper such as serializeBoxShadow() built", async () => {
      const { theme: appTheme } = await import("../templates/styles/theme.js");
      const source = `
        import { css, theme } from "@/design-engine";
        css({ boxShadow: theme.boxShadows.surface });
      `;

      expect(stylesOf(source, { modules: { "src/design-engine/index.ts": { theme: appTheme } } }))
        .toEqual([{ boxShadow: appTheme.boxShadows.surface }]);
      expect(appTheme.boxShadows.surface).toMatch(/^0px 0px 0px 0px rgba/);
    });

    it("resolves style module exports, by name, by namespace, and through the Design Engine's re-export", () => {
      const elements = {
        fieldStyles: { color: "black" },
        fieldSizes: { sm: { padding: "4px" }, md: { padding: "8px" } },
      };
      const source = `
        import { css, elementStyles } from "@/design-engine";
        import { fieldStyles } from "@/design-engine/styles/elements.styles";
        import * as cards from "@/cards.styles";
        css(fieldStyles, cards.cardStyles, elementStyles.fieldSizes[props.size ?? "md"]);
      `;

      expect(stylesOf(source, {
        modules: {
          "src/design-engine/index.ts": { theme, elementStyles: elements },
          "src/design-engine/styles/elements.styles.ts": elements,
          "src/cards.styles.ts": { cardStyles: { borderRadius: "4px" } },
        },
      })).toEqual([{ color: "black" }, { borderRadius: "4px" }, { padding: "4px" }, { padding: "8px" }]);
    });

    it("fails on a style imported from a file that is not a style module", () => {
      const source = [
        "import { css } from \"@/design-engine\";",
        "import { sharedStyles } from \"@/components/shared\";",
        "css(sharedStyles);",
      ].join("\n");

      expect(scan(source)).toEqual({
        styles: [],
        errors: [[
          "design-engine: move this style to a `.styles.ts` file",
          "  src/Test.tsx:3:5",
          "  sharedStyles",
          "  sharedStyles is imported from \"@/components/shared\", which is not a style module.",
          "  The build can only read styles from style modules and theme from the Design Engine.",
          "  See \"Style modules\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#style-modules",
        ].join("\n")],
      });
    });

    describe("theme.ts", () => {
      const palette = { zinc: { 500: "oklch(0.55 0 0)" } };
      const light = { textColor: "oklch(0.2 0 0)" };
      const themeModules: ScanInput["modules"] = {
        ...modules,
        [themeFile]: { theme, palette, light, dark: light, colorModes: { light, dark: light }, sizes: theme.sizes },
      };

      it("resolves theme imported from theme.ts", () => {
        const source = `
          import { css } from "@/design-engine";
          import { theme } from "@/design-engine/styles/theme";
          css({ color: theme.colors.ink });
        `;

        expect(stylesOf(source, { modules: themeModules })).toEqual([{ color: "oklch(0.2 0 0)" }]);
      });

      // A raw color writes a class that dark mode can't change, so styles read colors through theme.colors.
      it("fails on palette read from theme.ts, and says to use a color token", () => {
        const source = [
          "import { css } from \"@/design-engine\";",
          "import { palette } from \"@/design-engine/styles/theme\";",
          "css({ color: palette.zinc[500] });",
        ].join("\n");

        expect(scan(source, { modules: themeModules })).toEqual({
          styles: [{ style: {}, line: 3, column: 5 }],
          errors: [[
            "design-engine: use a color token from `theme.colors`",
            "  src/Test.tsx:3:14",
            "  palette",
            "  palette reads `palette` from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
            "  Fix: use a token such as `theme.colors.textColor`, which changes with the color mode.",
            "  See \"Light and dark mode\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#light-and-dark-mode",
          ].join("\n")],
        });
      });

      it("fails on every other export of theme.ts, under any name", () => {
        const source = `
          import { css } from "@/design-engine";
          import { light, dark as night, colorModes, sizes } from "@/design-engine/styles/theme";
          css({ color: light.textColor, backgroundColor: night.textColor, borderColor: colorModes.dark.textColor, padding: sizes[2] });
        `;
        const { errors } = scan(source, { modules: themeModules });

        expect(errors.map(error => error.split("\n")[3])).toEqual([
          "  light reads `light` from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
          "  night reads `dark` from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
          "  colorModes reads `colorModes` from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
          "  sizes reads `sizes` from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
        ]);
      });

      // Otherwise `engine.palette.zinc[500]` would read a raw color through the namespace.
      it("fails on a namespace import of theme.ts", () => {
        const source = `
          import { css } from "@/design-engine";
          import * as engine from "@/design-engine/styles/theme";
          css({ color: engine.palette.zinc[500] });
        `;
        const { errors } = scan(source, { modules: themeModules });

        expect(errors).toHaveLength(1);
        expect(errors[0]).toContain(
          "engine reads every export from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
        );
      });

      describe("in a style module", () => {
        // The plugin loads every style module into `modules`, which is how the scanner knows the file is one.
        const file = "src/swatch.styles.ts";
        const styleModules: ScanInput["modules"] = { ...themeModules, [file]: {} };

        // The plugin reads the export directly, so no css() call reads the raw color.
        it("fails on palette imported from theme.ts without a css() call", () => {
          const source = [
            "import { palette } from \"@/design-engine/styles/theme\";",
            "export const swatch = { color: palette.zinc[500] };",
          ].join("\n");

          expect(scan(source, { file, modules: styleModules }).errors).toEqual([[
            "design-engine: use a color token from `theme.colors`",
            "  src/swatch.styles.ts:1:10",
            "  palette",
            "  palette reads `palette` from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
            "  Fix: use a token such as `theme.colors.textColor`, which changes with the color mode.",
            "  See \"Light and dark mode\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#light-and-dark-mode",
          ].join("\n")]);
        });

        it("fails on a namespace or default import of theme.ts", () => {
          const source = `
            import engine from "@/design-engine/styles/theme";
            import * as all from "@/design-engine/styles/theme";
          `;
          const { errors } = scan(source, { file, modules: styleModules });

          expect(errors.map(error => error.split("\n")[3])).toEqual([
            "  engine reads `default` from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
            "  all reads every export from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
          ]);
        });

        it("reports the import once when a css() call reads it too", () => {
          const source = `
            import { css } from "@/design-engine";
            import { palette } from "@/design-engine/styles/theme";
            export const swatch = css({ color: palette.zinc[500] });
          `;

          expect(scan(source, { file, modules: styleModules }).errors).toHaveLength(1);
        });

        it("allows theme and type imports from theme.ts", () => {
          const source = `
            import { theme, type light } from "@/design-engine/styles/theme";
            import type { palette } from "@/design-engine/styles/theme";
            export const swatch = { color: theme.colors.ink };
          `;

          expect(scan(source, { file, modules: styleModules }).errors).toEqual([]);
        });
      });
    });
  });

  describe("runtime values", () => {
    it("fails on a signal in a style value with the file, line, expression, and both fixes", () => {
      const source = [
        "import { css } from \"@/design-engine\";",
        "",
        "export function ProgressBar(props: { value: number }) {",
        "  const pct = () => props.value * 100;",
        "",
        "  return (",
        "    <div",
        "      class={css({ width: `${pct()}%` })}",
        "    />",
        "  );",
        "}",
      ].join("\n");

      expect(scan(source, { file: "src/components/ProgressBar.tsx" })).toEqual({
        styles: [{ style: {}, line: 8, column: 18 }],
        errors: [[
          "design-engine: can't resolve a style value at build time",
          "  src/components/ProgressBar.tsx:8:20",
          "  width: `${pct()}%`",
          "  The value depends on pct(), which is only known at runtime.",
          "  Fix: use a CSS variable set in `style`, or a lookup object.",
          "  See \"Dynamic values\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#dynamic-values",
        ].join("\n")],
      });
    });

    it("fails on a prop inside a nested condition, or inside a const that a call uses", () => {
      const source = `
        function Box(props: { c: string; w: string }) {
          const sized = { width: props.w };
          return <div class={css({ "&:hover": { color: props.c } }, sized)} />;
        }
      `;

      const { errors } = scan(source);

      expect(errors).toHaveLength(2);
      expect(errors[0]).toContain("  color: props.c\n  The value depends on props.c, which is only known at runtime.");
      expect(errors[1]).toContain("  width: props.w\n  The value depends on props.w, which is only known at runtime.");
    });

    it("builds a template value from theme values", () => {
      const source = `
        import { css, theme } from "@/design-engine";
        css({ padding: \`\${theme.sizes[1]} \${theme.sizes[2]}\` });
      `;

      expect(stylesOf(source)).toEqual([{ padding: "0.25rem 0.5rem" }]);
    });

    it("lets a component pass a whole style object from a prop to css(), and spread one", () => {
      const source = `
        function Button(props: { cssOverrides?: StyleObject }) {
          return <button class={css({ color: "red" }, props.cssOverrides, { ...props.cssOverrides, gap: "4px" })} />;
        }
      `;

      expect(stylesOf(source)).toEqual([{ color: "red" }, { gap: "4px" }]);
    });

    it("generates the fallback of a prop with || or ??", () => {
      const source = `
        function Box(props: { cssOverrides?: StyleObject; on?: StyleObject }) {
          return <div class={css(props.cssOverrides ?? { color: "red" }, props.on || { gap: "4px" })} />;
        }
      `;

      expect(stylesOf(source)).toEqual([{ color: "red" }, { gap: "4px" }]);
    });

    it("fails on a whole style that comes from a call or a signal rather than a prop", () => {
      const source = [
        "function Box(props: { w: string }) {",
        "  const [style] = createSignal({ color: \"red\" });",
        "  return <div class={css(sized(props.w), { ...style() })} />;",
        "}",
      ].join("\n");

      expect(scan(source)).toEqual({
        styles: [{ style: {}, line: 3, column: 42 }],
        errors: [
          [
            "design-engine: can't resolve a style at build time",
            "  src/Test.tsx:3:26",
            "  sized(props.w)",
            "  The style depends on sized(props.w), which is only known at runtime.",
            "  Fix: write the style object in this file, or take it as a prop such as `cssOverrides`.",
            "  See \"Whole styles and cssOverrides\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#whole-styles-and-cssoverrides",
          ].join("\n"),
          [
            "design-engine: can't resolve a style at build time",
            "  src/Test.tsx:3:44",
            "  ...style()",
            "  The style depends on style(), which is only known at runtime.",
            "  Fix: write the style object in this file, or take it as a prop such as `cssOverrides`.",
            "  See \"Whole styles and cssOverrides\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#whole-styles-and-cssoverrides",
          ].join("\n"),
        ],
      });
    });

    it("treats props passed through Solid's merge() or omit() as props", () => {
      const source = `
        import { merge, omit } from "solid-js";
        function Button(_props: { size?: string; onClick?: () => void; cssOverrides?: StyleObject }) {
          const handler = () => {};
          const local = omit(_props, "onClick");
          const props = merge({ size: "md", onClick: handler }, local);
          return (
            <>
              <button class={css({ color: "red" }, props.cssOverrides)} />
              <Icon cssOverrides={props.cssOverrides} />
            </>
          );
        }
      `;

      expect(stylesOf(source)).toEqual([{ color: "red" }]);
    });

    it("still fails on a value from merged props, and on a whole style from a merge() that isn't Solid's", () => {
      const source = [
        "import { merge } from \"solid-js\";",
        "import { merge as deepMerge } from \"lodash\";",
        "function Box(_props: { w: string; cssOverrides?: StyleObject }) {",
        "  const props = merge({ w: \"auto\" }, _props);",
        "  return <div class={css({ width: props.w }, deepMerge({}, _props).cssOverrides)} />;",
        "}",
      ].join("\n");

      const { errors } = scan(source);

      expect(errors).toHaveLength(2);
      expect(errors[0]).toContain("  width: props.w\n  The value depends on props.w, which is only known at runtime.");
      expect(errors[1]).toContain("  The style depends on deepMerge({}, _props).cssOverrides, which is only known at runtime.");
    });

    it("treats a loop or catch variable as a runtime value, not as an outer const with the same name", () => {
      const source = `
        const c = "red";
        for (const c of colors) css({ color: c });
        try {} catch (c) { css({ color: c }); }
      `;

      const { errors } = scan(source);

      expect(errors).toHaveLength(2);
      expect(errors[0]).toContain("The value depends on c, which is only known at runtime.");
      expect(errors[1]).toContain("The value depends on c, which is only known at runtime.");
    });
  });

  describe("firstThatWorks()", () => {
    // The fallback values each scanned style holds for a key.
    function fallbackValues(source: string, key: string): unknown[] {
      return stylesOf(source).map((style) => {
        const value = (style as Record<string, unknown>)[key];
        return isFirstThatWorks(value) ? value.values : value;
      });
    }

    it("builds a fallback from a call imported from the package, under any name or through a namespace", () => {
      const source = `
        import { firstThatWorks, firstThatWorks as ftw } from "@thega/design-engine";
        import * as engine from "@thega/design-engine";
        css({ minHeight: firstThatWorks("100dvh", "100vh") });
        css({ position: ftw("sticky", "-webkit-sticky", "fixed") });
        css({ marginTop: engine.firstThatWorks("1lh", "1rem") });
      `;
      const [first, second, third] = stylesOf(source) as Record<string, unknown>[];

      expect(first).toEqual({ minHeight: firstThatWorks("100dvh", "100vh") });
      expect(isFirstThatWorks(first.minHeight)).toBe(true);
      expect(isFirstThatWorks(second.position) && second.position.values).toEqual(["sticky", "-webkit-sticky", "fixed"]);
      expect(isFirstThatWorks(third.marginTop) && third.marginTop.values).toEqual(["1lh", "1rem"]);
    });

    it("reads its values from theme tokens, consts, templates, and both branches of a ternary", () => {
      const source = `
        import { firstThatWorks } from "@thega/design-engine";
        import { theme } from "@/design-engine";
        const fallback = "100vh";
        function Page(props: { short: boolean }) {
          return <main class={css({ minHeight: firstThatWorks(props.short ? \`\${theme.sizes[2]}\` : "100dvh", fallback) })} />;
        }
      `;

      expect(fallbackValues(source, "minHeight")).toEqual([["0.5rem", "100vh"], ["100dvh", "100vh"]]);
    });

    it("resolves a fallback held in a const", () => {
      const source = `
        import { firstThatWorks } from "@thega/design-engine";
        const screenHeight = firstThatWorks("100dvh", "100vh");
        css({ minHeight: screenHeight, "&:hover": { height: screenHeight } });
      `;

      expect(stylesOf(source)).toEqual([{ minHeight: screenHeight(), "&:hover": { height: screenHeight() } }]);

      function screenHeight() {
        return firstThatWorks("100dvh", "100vh");
      }
    });

    it("fails on a value only known at runtime, and names it", () => {
      const source = [
        "import { firstThatWorks } from \"@thega/design-engine\";",
        "function Page(props: { h: string }) {",
        "  return <main class={css({ minHeight: firstThatWorks(props.h, \"100vh\") })} />;",
        "}",
      ].join("\n");

      const { errors } = scan(source);

      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain("  The value depends on props.h, which is only known at runtime.");
    });

    it("fails on a call with one value or a value that isn't a string, with the file and line", () => {
      const source = [
        "import { firstThatWorks } from \"@thega/design-engine\";",
        "css({ minHeight: firstThatWorks(\"100dvh\") });",
        "css({ width: firstThatWorks(\"10rem\", 160) });",
      ].join("\n");

      const { styles, errors } = scan(source);

      expect(styles.map(({ style }) => style)).toEqual([{}, {}]);
      expect(errors).toEqual([
        [
          "design-engine: fix this firstThatWorks() call",
          "  src/Test.tsx:2:18",
          "  firstThatWorks(\"100dvh\")",
          "  firstThatWorks() needs at least two values, the preferred value first and then its fallbacks, such as firstThatWorks(\"100dvh\", \"100vh\").",
          "  See \"Value fallbacks\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#value-fallbacks",
        ].join("\n"),
        expect.stringContaining("  firstThatWorks() takes string values only, and value 2 is 160."),
      ]);
    });

    it("fails on var() in a value before the last", () => {
      const source = [
        "import { firstThatWorks } from \"@thega/design-engine\";",
        "css({ color: firstThatWorks(\"var(--colors-textColor)\", \"#222222\") });",
      ].join("\n");

      const { errors } = scan(source);

      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain("  firstThatWorks() value 1 is var(--colors-textColor), and only the last value can use var().");
    });

    it("fails on a fallback inside a template string, with the file and line", () => {
      const source = [
        "import { firstThatWorks } from \"@thega/design-engine\";",
        "const screenHeight = firstThatWorks(\"100dvh\", \"100vh\");",
        "css({ minHeight: `calc(${screenHeight} - 4rem)`, color: \"red\" });",
      ].join("\n");

      const { styles, errors } = scan(source);

      expect(styles.map(({ style }) => style)).toEqual([{ color: "red" }]);
      expect(errors).toEqual([
        [
          "design-engine: fix this template string",
          "  src/Test.tsx:3:18",
          "  `calc(${screenHeight} - 4rem)`",
          "  firstThatWorks(100dvh, 100vh) can't go inside a string, such as `calc(${sizes.screenHeight} - 4rem)`, because it holds more than one value. Write the whole value in each argument instead, such as firstThatWorks(\"calc(100dvh - 4rem)\", \"calc(100vh - 4rem)\").",
          "  See \"Value fallbacks\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#value-fallbacks",
        ].join("\n"),
      ]);
    });

    it("treats a firstThatWorks() that isn't the package's as a runtime value", () => {
      const source = `
        import { firstThatWorks } from "./local";
        css({ minHeight: firstThatWorks("100dvh", "100vh") });
      `;

      expect(scan(source).errors[0]).toContain("which is only known at runtime");
    });
  });

  describe("keys", () => {
    it("fails on a computed key, even one a const resolves, and keeps the other keys", () => {
      const source = [
        "const prop = \"color\";",
        "css({ [prop]: \"red\", gap: \"4px\" });",
      ].join("\n");

      expect(scan(source)).toEqual({
        styles: [{ style: { gap: "4px" }, line: 2, column: 5 }],
        errors: [[
          "design-engine: use a plain key in a style object",
          "  src/Test.tsx:2:7",
          "  [prop]: \"red\"",
          "  The key [prop] is computed, and the build only reads keys that are written out.",
          "  Fix: write the key out, or choose between whole style objects with a lookup object.",
          "  See \"Fix B uses a lookup object\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#fix-b-uses-a-lookup-object",
        ].join("\n")],
      });
    });
  });

  describe("literals", () => {
    it("skips a null or false argument, as css() does", () => {
      const source = `
        function Box(props: { on: boolean }) {
          return <div class={css(props.on ? { color: "red" } : null, props.on ? { gap: "4px" } : false)} />;
        }
      `;

      expect(stylesOf(source)).toEqual([{ color: "red" }, { gap: "4px" }]);
    });
  });

  describe("css() imports", () => {
    it("scans css() under another name and through a namespace import", () => {
      const source = `
        import { css as cx } from "@/design-engine";
        import * as engine from "@/design-engine";
        cx({ color: "red" });
        engine.css({ gap: "4px" });
      `;

      expect(stylesOf(source)).toEqual([{ color: "red" }, { gap: "4px" }]);
    });
  });

  describe("cssOverrides", () => {
    it("generates a cssOverrides literal from the file where the parent writes it", () => {
      const source = [
        "import { theme } from \"@/design-engine\";",
        "export const Page = () => (",
        "  <Button variant=\"primary\" cssOverrides={{ color: theme.colors.paper, \"&:hover\": { outlineColor: \"red\" } }} />",
        ");",
      ].join("\n");

      expect(scan(source)).toEqual({
        styles: [{
          style: { color: "oklch(0.98 0 0)", "&:hover": { outlineColor: "red" } },
          line: 3,
          column: 43,
        }],
        errors: [],
      });
    });

    it("lets a wrapper forward props.cssOverrides to another component", () => {
      const source = `
        function SaveButton(props: { cssOverrides?: StyleObject }) {
          return <Button variant="primary" cssOverrides={props.cssOverrides} />;
        }
      `;

      expect(scan(source)).toEqual({ styles: [], errors: [] });
    });

    it("fails on a cssOverrides value that comes from a prop, with the file and line", () => {
      const source = [
        "function Wide(props: { w: string }) {",
        "  return <Button variant=\"primary\" cssOverrides={{ width: props.w }} />;",
        "}",
      ].join("\n");

      const { errors } = scan(source);

      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain("can't resolve a style value at build time\n  src/Test.tsx:2:52\n  width: props.w\n");
    });
  });
});
