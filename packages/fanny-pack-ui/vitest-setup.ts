// Registers @testing-library/jest-dom's matchers (toHaveTextContent etc.)
// with vitest's expect, including their types.
import "@testing-library/jest-dom/vitest";

// jsdom has no matchMedia, and the playground reads the "@xl" breakpoint through it. This default reports a
// narrow screen that never changes, so the sidebar starts as a closed drawer. Tests that need a wide screen stub
// their own with vi.stubGlobal, and vi.unstubAllGlobals brings this one back.
if (typeof window !== "undefined") window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList;

// jsdom has no ResizeObserver, and the playground measures its header with one. Like a browser, this default reports
// each observed element once when observing starts, at 0px, which is the height jsdom gives every element. Tests that
// need another size stub their own with vi.stubGlobal.
if (typeof window !== "undefined") window.ResizeObserver ??= class {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const entry = { target, borderBoxSize: [{ blockSize: 0, inlineSize: 0 }] };
    this.callback([entry as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  unobserve() {}
  disconnect() {}
};
