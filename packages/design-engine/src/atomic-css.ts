// Writes the atomic-class stylesheet and decides its rule order (ADR 0005, sections 6, 7, 10). It parses selectors with
// css-tree, so it runs only in Node. The browser's css() uses engine.ts, which has no css-tree.
import { parse } from "css-tree";
import type { CssNode, List } from "css-tree";
import { createEngine, toCSSProperty } from "./engine.js";
import type { CSSRule, EngineTheme, ShorthandTable } from "./engine.js";
import { forgivingPseudoClasses, pseudoSelectors } from "./mappings.js";

// The groups of a rule's selector, in stylesheet order. The at-rule rules come after all three, and each run of them with
// the same aliases has the three groups again.
const Group = { Plain: 0, Selector: 1, PseudoElement: 2 } as const;

// What the sort reads from a rule's selector.
type SelectorFacts = {
  group: typeof Group[keyof typeof Group];
  // The place of the highest-listed pseudo-class in the order list, or -1 when there is none.
  rank: number;
  // The simple selectors other than the atomic class, at the top level only, in the longest list item.
  conditionCount: number;
};

const pseudoRank = new Map<string, number>(pseudoSelectors.map((pseudo, index) => [pseudo, index]));

// The rank of the highest-listed pseudo-class in a list of nodes, at any depth that counts: :is() and :where() rank by
// their argument, :not() ranks first, and every other functional pseudo-class, :has() included, takes its own place.
function rankOf(nodes: List<CssNode> | null | undefined): number {
  let rank = -1;
  nodes?.forEach((node) => {
    if (node.type === "SelectorList" || node.type === "Selector") {
      rank = Math.max(rank, rankOf(node.children));
    }
    else if (node.type === "PseudoClassSelector") {
      const name = node.name.toLowerCase();
      if (forgivingPseudoClasses.has(name)) rank = Math.max(rank, rankOf(node.children));
      else if (name !== "not") rank = Math.max(rank, pseudoRank.get(node.children ? `:${name}()` : `:${name}`) ?? -1);
    }
  });
  return rank;
}

// CSS property → the number of shorthands that cover it, so margin is 0, margin-inline is 1, and
// margin-inline-start is 2. A property no shorthand covers is 0. The table is fully expanded, so a property
// always has more covering shorthands than any shorthand that covers it, and sorting by this count puts every
// shorthand before its longhands.
function buildDepthMap(shorthands: ShorthandTable): Map<string, number> {
  const map = new Map<string, number>();
  for (const longhands of Object.values(shorthands)) {
    for (const longhand of longhands) {
      const property = toCSSProperty(longhand);
      map.set(property, (map.get(property) ?? 0) + 1);
    }
  }
  return map;
}

// Matches an @starting-style at-rule, up to the end of its name.
const startingStylePattern = /^\s*@starting-style(?![\w-])/i;

function isStartingStyle(rule: CSSRule): boolean {
  return rule.atRules.some(atRule => startingStylePattern.test(atRule));
}

// A starting-style rule gets ":not(#\#)" right after each atomic class in its selector. Every element without
// id="#" matches it, so the rule matches the same elements and gains an ID's specificity, and a starting value beats
// every rule made of classes and pseudo-classes (ADR 0005, section 11). Putting it right after the class, not at the
// end, keeps a pseudo-element last, as in ".c:not(#\#)::backdrop".
function serializeRule(rule: CSSRule): string {
  const { classSelector } = rule;
  const selector = isStartingStyle(rule) ? rule.selector.split(classSelector).join(`${classSelector}:not(#\\#)`) : rule.selector;
  const decl = `${selector}{${rule.property}:${rule.value}}`;
  return rule.atRules.reduceRight((inner, atRule) => `${atRule}{${inner}}`, decl);
}

// Builds the stylesheet writer for a theme. Alias rules sort by the place of their aliases in its atRuleAliases, and
// the shorthand table puts shorthands before their longhands. The engine turns style objects into rules: pass the one
// the caller already has for this theme, so the token map isn't built twice.
export function createAtomicCSS(
  theme: EngineTheme,
  shorthands: ShorthandTable,
  engine: Pick<ReturnType<typeof createEngine>, "generateAtomicRules"> = createEngine(theme),
) {
  const depthMap = buildDepthMap(shorthands);
  const aliasIndex = new Map(Object.keys(theme.atRuleAliases).map((alias, index) => [alias, index]));
  // The aliases that are @starting-style. Starting-style rules sort after every other rule, so these aliases don't
  // take part in the alias order.
  const startingAliases = new Set(
    Object.entries(theme.atRuleAliases).filter(([, value]) => startingStylePattern.test(value)).map(([alias]) => alias),
  );
  const orderedAliases = (rule: CSSRule) => rule.aliases.filter(alias => !startingAliases.has(alias));

  function selectorFacts(rule: CSSRule): SelectorFacts {
    const { classSelector } = rule;
    if (rule.selector === classSelector) return { group: Group.Plain, rank: -1, conditionCount: 0 };
    const ast = parse(rule.selector, { context: "selectorList" });
    let hasPseudoElement = false;
    let conditionCount = 0;
    if (ast.type === "SelectorList") {
      ast.children.forEach((item) => {
        if (item.type !== "Selector") return;
        let count = 0;
        item.children.forEach((node) => {
          if (node.type === "PseudoElementSelector") hasPseudoElement = true;
          // css-tree keeps a class name as written, escapes included.
          if (node.type === "Combinator" || (node.type === "ClassSelector" && `.${node.name}` === classSelector)) return;
          count++;
        });
        conditionCount = Math.max(conditionCount, count);
      });
    }
    return {
      group: hasPseudoElement ? Group.PseudoElement : Group.Selector,
      rank: ast.type === "SelectorList" ? rankOf(ast.children) : -1,
      conditionCount,
    };
  }

  // Compares two alias lists: by the place of each alias in atRuleAliases, outer alias first, and a list that stops
  // sooner comes first (ADR 0005, section 10).
  function compareAliases(a: string[], b: string[]): number {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const difference = (aliasIndex.get(a[i]) ?? -1) - (aliasIndex.get(b[i]) ?? -1);
      if (difference !== 0) return difference;
    }
    return a.length - b.length;
  }

  // Sorts rules so that a tie always goes the same way, whatever order the files were read in:
  // 1. the groups: plain, selector, pseudo-element, then at-rule rules, which sort by their aliases first and then
  //    by the first three groups. Starting-style rules come after all of them, and sort among themselves the same
  //    way by their other aliases (ADR 0005, section 11);
  // 2. the rank of the highest-listed pseudo-class (section 6);
  // 3. the condition count, so a longer chain comes later;
  // 4. shorthands before the longhands they cover, so a later css() argument's longhand beats an earlier shorthand;
  // 5. the selector text.
  function sortRules(rules: CSSRule[]): CSSRule[] {
    const facts = new Map(rules.map(rule => [rule, selectorFacts(rule)]));
    const depth = (rule: CSSRule) => depthMap.get(rule.property) ?? 0;
    return rules.sort((a, b) => {
      const factsA = facts.get(a)!;
      const factsB = facts.get(b)!;
      const isStartingA = isStartingStyle(a);
      if (isStartingA !== isStartingStyle(b)) return isStartingA ? 1 : -1;
      const isAtRuleA = a.atRules.length > 0;
      const isAtRuleB = b.atRules.length > 0;
      if (isAtRuleA !== isAtRuleB) return isAtRuleA ? 1 : -1;
      return compareAliases(orderedAliases(a), orderedAliases(b))
        || factsA.group - factsB.group
        || factsA.rank - factsB.rank
        || factsA.conditionCount - factsB.conditionCount
        || depth(a) - depth(b)
        || (a.selector < b.selector ? -1 : a.selector > b.selector ? 1 : 0);
    });
  }

  // Serialises atomic rules to CSS text, one rule per class, in the order sortRules gives.
  function generateAtomicCSS(styleObjs: Record<string, unknown>[]): string {
    // Class name → the CSS text of its rule.
    const seen = new Map<string, string>();
    const rules: CSSRule[] = [];

    for (const rule of engine.generateAtomicRules(styleObjs)) {
      const text = serializeRule(rule);
      const seenText = seen.get(rule.cls);
      // The same rule again, such as a flat key and the same chain written nested, is written once.
      if (seenText === text) continue;
      // The class-name encoding gives different rules different classes (ADR 0005, section 8). One class can only
      // have one rule, so if two ever share one, the build fails instead of writing a stylesheet that picks one.
      if (seenText !== undefined) {
        throw new Error(
          `design-engine: two different rules make the class "${rule.cls}": "${seenText}" and "${text}". This is a bug in the class-name encoding. Please report it at https://github.com/SamuelEarl/backops-solidjs/issues`,
        );
      }
      seen.set(rule.cls, text);
      rules.push(rule);
    }

    return sortRules(rules).map(serializeRule).join("\n");
  }

  return { generateAtomicCSS };
}
