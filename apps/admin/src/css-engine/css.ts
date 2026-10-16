import { createEngine } from "./engine";
import { theme } from "./theme";
import type { ClassNames, StyleObject } from "./types";

const { generateAtomicRules } = createEngine(theme);

let styleEl: HTMLStyleElement | null = null;
const injected = new Set<string>();

function getStyleEl(): HTMLStyleElement {
  if (!styleEl) {
    styleEl = document.createElement("style");
    document.head.appendChild(styleEl);
  }
  return styleEl;
}

export function css(...styleObjs: StyleObject[]): ClassNames {
  const rules = generateAtomicRules(styleObjs);

  if (typeof document !== "undefined") {
    const el = getStyleEl();
    for (const rule of rules) {
      if (!injected.has(rule.cls)) {
        const decl = `${rule.selector}{${rule.property}:${rule.value}}`;
        el.textContent += rule.mediaQuery ? `${rule.mediaQuery}{${decl}}` : decl;
        injected.add(rule.cls);
      }
    }
  }

  return [...new Set(rules.map(r => r.cls))].join(" ") as ClassNames;
}
