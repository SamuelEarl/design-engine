import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { css } from "@/design-engine";
import registry from "../../registry.json";
import Playground from "./Playground";

// jsdom 25 has no showModal() or close() on <dialog>, and no getAnimations(). The Modal calls all three.
// These set the `open` attribute, which is what the role queries read, and report no running animations.
const dialogPrototype = HTMLDialogElement.prototype;
const { showModal, close, getAnimations } = dialogPrototype;
beforeAll(() => {
  dialogPrototype.getAnimations = () => [];
  dialogPrototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  dialogPrototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
afterAll(() => {
  dialogPrototype.getAnimations = getAnimations;
  dialogPrototype.showModal = showModal;
  dialogPrototype.close = close;
});

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
});

describe("Playground", () => {
  it.each(Object.keys(registry.components))("has a section for the %s component", (name) => {
    render(() => <Playground />);
    expect(screen.getByRole("region", { name })).toBeInTheDocument();
  });

  it("shows each button variant", () => {
    render(() => <Playground />);
    const buttons = within(screen.getByRole("region", { name: "buttons" }));
    for (const name of ["Primary", "Secondary", "Tertiary"]) {
      expect(buttons.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("shows working form controls", () => {
    render(() => <Playground />);
    const checkbox = screen.getByRole("checkbox", { name: "Free shipping" });
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(screen.getByRole("textbox", { name: "Product name" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Price" })).toHaveValue("$89.99");
    expect(screen.getByRole("radio", { name: "Medium" })).toBeInTheDocument();
  });

  it("shows sportswear rows in the data table", () => {
    render(() => <Playground />);
    const table = screen.getByRole("table", { name: "Products" });
    expect(within(table).getByText("Trail Running Shoes")).toBeInTheDocument();
  });

  it("opens the modal from its button", () => {
    render(() => <Playground />);
    fireEvent.click(screen.getByRole("button", { name: "Open modal" }));
    flush();
    expect(screen.getByRole("dialog", { name: "Restock order" })).toBeInTheDocument();
  });

  it("switches the theme on <html>", () => {
    render(() => <Playground />);
    fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), { target: { value: "dark" } });
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });

  it("adds the size guide with its enter transition when you click its button", () => {
    render(() => <Playground />);
    const nesting = within(screen.getByRole("region", { name: "nesting" }));
    expect(nesting.queryByText(/Size guide:/)).not.toBeInTheDocument();
    fireEvent.click(nesting.getByRole("button", { name: "Show size guide" }));
    flush();
    expect(nesting.getByText(/Size guide:/).className).toContain("@starting__opacity_[0]");
  });
});

describe("Playground sidebar nav", () => {
  const componentNames = Object.keys(registry.components).sort();
  const designEngineNames = ["at-rule aliases", "nesting"];

  // jsdom has no scrollIntoView. This one records the element it was called on.
  let scrolledTo: Element[] = [];
  const { scrollIntoView } = Element.prototype;
  beforeEach(() => {
    scrolledTo = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolledTo.push(this);
    };
  });
  afterEach(() => {
    Element.prototype.scrollIntoView = scrollIntoView;
    window.history.replaceState(null, "", "/");
    vi.unstubAllGlobals();
  });

  const nav = () => screen.getByRole("navigation", { name: "Sections" });
  const drawer = () => nav().closest("aside")!;
  const group = (name: string) => within(nav()).getByRole("list", { name });
  const linkNames = (list: HTMLElement) => within(list).getAllByRole("link").map((link) => link.textContent);
  const sectionNames = () => screen.getAllByRole("region").map((region) => region.querySelector("h2")!.textContent);

  it.each(Object.keys(registry.components))("links to the %s section by its heading id", (name) => {
    render(() => <Playground />);
    const link = within(group("Components")).getByRole("link", { name });
    expect(link).toHaveAttribute("href", `#playground-${name}`);
    expect(document.getElementById(`playground-${name}`)).toHaveTextContent(name);
  });

  it("has one link per section heading", () => {
    render(() => <Playground />);
    const hrefs = within(nav()).getAllByRole("link").map((link) => link.getAttribute("href"));
    const headingIds = screen.getAllByRole("region").map((region) => `#${region.querySelector("h2")!.id}`);
    expect(hrefs).toEqual(headingIds);
  });

  it("lists the component sections alphabetically, then the Design Engine sections", () => {
    render(() => <Playground />);
    expect(sectionNames()).toEqual([...componentNames, ...designEngineNames]);
  });

  it("groups the links under Components and Design Engine, each in alphabetical order", () => {
    render(() => <Playground />);
    expect(linkNames(group("Components"))).toEqual(componentNames);
    expect(linkNames(group("Design Engine"))).toEqual(designEngineNames);
    const headings = within(nav()).getAllByRole("heading").map((heading) => heading.textContent);
    expect(headings).toEqual(["Components", "Design Engine"]);
  });

  it("gives every section heading an id without whitespace, so its link is a valid bookmark", () => {
    render(() => <Playground />);
    expect(within(group("Design Engine")).getByRole("link", { name: "at-rule aliases" })).toHaveAttribute(
      "href",
      "#playground-at-rule-aliases",
    );
    for (const region of screen.getAllByRole("region")) expect(region.querySelector("h2")!.id).not.toMatch(/\s/);
  });

  // An absolutely positioned element in a section, like the Price input's hidden description, is placed against
  // main, so it stays inside main's scroll box. Without it, it stretches the page and the window scrolls at @xl.
  it("makes main the box that positioned elements in the sections are placed against", () => {
    render(() => <Playground />);
    expect([...document.querySelector("main")!.classList]).toContain(css({ position: "relative" }));
  });

  it("scrolls to the section in the URL hash when the page opens", () => {
    window.history.replaceState(null, "", "/#playground-tables");
    render(() => <Playground />);
    flush();
    expect(scrolledTo).toEqual([document.getElementById("playground-tables")]);
  });

  it("ignores a URL hash that isn't valid percent-encoding", () => {
    window.history.replaceState(null, "", "/#%E0%A4");
    expect(() => {
      render(() => <Playground />);
      flush();
    }).not.toThrow();
    expect(scrolledTo).toEqual([]);
  });

  it("waits for the header's height before it scrolls to the section in the URL hash", () => {
    // This ResizeObserver holds its report until the test sends it, the way a browser reports after layout.
    let report = (_height: number) => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private callback: ResizeObserverCallback) {}
        observe(target: Element) {
          report = (height) => {
            const entry = { target, borderBoxSize: [{ blockSize: height, inlineSize: 400 }] };
            this.callback([entry as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
          };
        }
        disconnect() {}
      },
    );
    window.history.replaceState(null, "", "/#playground-tables");
    render(() => <Playground />);
    flush();
    expect(scrolledTo).toEqual([]);

    const page = document.querySelector("header")!.parentElement!;
    let heightWhenScrolled = "";
    Element.prototype.scrollIntoView = function (this: Element) {
      heightWhenScrolled = page.style.getPropertyValue("--playground-header-height");
      scrolledTo.push(this);
    };
    report(120);
    report(168);
    expect(scrolledTo).toEqual([document.getElementById("playground-tables")]);
    expect(heightWhenScrolled).toBe("120px");
  });

  describe("below @xl", () => {
    const menuButton = () => screen.getByRole("button", { name: "Sections menu" });

    function openDrawer() {
      render(() => <Playground />);
      fireEvent.click(menuButton());
      flush();
    }

    it("starts with the drawer closed", () => {
      render(() => <Playground />);
      flush();
      expect(menuButton()).toHaveAttribute("aria-expanded", "false");
      expect(menuButton()).toHaveAttribute("aria-controls", "playground-nav");
      expect(drawer()).toHaveAttribute("inert");
    });

    it("opens the drawer from the menu button, makes the page behind it inert and moves focus in", () => {
      openDrawer();
      expect(menuButton()).toHaveAttribute("aria-expanded", "true");
      expect(document.querySelector("main")).toHaveAttribute("inert");
      expect(document.querySelector("header")).toHaveAttribute("inert");
      expect(document.body.style.overflow).toBe("hidden");
      expect(screen.getByRole("button", { name: "Close menu" })).toHaveFocus();
    });

    it("closes on Escape and returns focus to the menu button", () => {
      render(() => <Playground />);
      menuButton().focus();
      fireEvent.click(menuButton());
      flush();
      fireEvent.keyDown(document, { key: "Escape" });
      flush();
      expect(menuButton()).toHaveAttribute("aria-expanded", "false");
      expect(document.querySelector("main")).not.toHaveAttribute("inert");
      expect(document.body.style.overflow).toBe("");
      expect(menuButton()).toHaveFocus();
    });

    // Safari doesn't focus a button when you click it, so the menu button isn't the active element when the drawer
    // opens. fireEvent.click doesn't focus it either.
    it("returns focus to the menu button on close even when clicking it didn't focus it", () => {
      openDrawer();
      fireEvent.keyDown(document, { key: "Escape" });
      flush();
      expect(menuButton()).toHaveFocus();
    });

    it("adds one history entry when you click the link to the section already in the URL", () => {
      openDrawer();
      fireEvent.click(within(group("Components")).getByRole("link", { name: "modals" }));
      flush();
      const length = window.history.length;
      fireEvent.click(menuButton());
      flush();
      fireEvent.click(within(group("Components")).getByRole("link", { name: "modals" }));
      flush();
      expect(window.history.length).toBe(length);
      expect(scrolledTo).toEqual([
        document.getElementById("playground-modals"),
        document.getElementById("playground-modals"),
      ]);
    });

    it("closes when you click a link, then scrolls to the section and puts it in the URL", () => {
      openDrawer();
      fireEvent.click(within(group("Components")).getByRole("link", { name: "modals" }));
      flush();
      expect(menuButton()).toHaveAttribute("aria-expanded", "false");
      expect(document.querySelector("main")).not.toHaveAttribute("inert");
      expect(scrolledTo).toEqual([document.getElementById("playground-modals")]);
      expect(window.location.hash).toBe("#playground-modals");
    });

    it("keeps headings clear of the sticky header at its measured height", () => {
      // jsdom has no layout. This ResizeObserver reports the header as 168px tall, its height at 320px wide.
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(private callback: ResizeObserverCallback) {}
          observe(target: Element) {
            const entry = { target, borderBoxSize: [{ blockSize: 168, inlineSize: 320 }] };
            this.callback([entry as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
          }
          disconnect() {}
        },
      );
      render(() => <Playground />);
      flush();
      const page = document.querySelector("header")!.parentElement!;
      expect(page.style.getPropertyValue("--playground-header-height")).toBe("168px");
      expect([...document.getElementById("playground-tables")!.classList]).toContain(
        css({ scrollMarginTop: "calc(var(--playground-header-height, 0px) + 1rem)" }),
      );
    });

    it("turns off the drawer's slide for reduced-motion users", () => {
      render(() => <Playground />);
      expect([...drawer().classList]).toContain(css({ "@reducedMotion": { transition: "none" } }));
    });
  });

  describe("from @xl up", () => {
    beforeEach(() => {
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
    });

    it("keeps the sidebar open beside the content and lets a link scroll on its own", () => {
      render(() => <Playground />);
      flush();
      expect(drawer()).not.toHaveAttribute("inert");
      expect(document.querySelector("main")).not.toHaveAttribute("inert");
      const link = within(group("Components")).getByRole("link", { name: "tables" });
      // fireEvent returns false when a handler called preventDefault(). The browser handles the bookmark link.
      expect(fireEvent.click(link)).toBe(true);
    });
  });
});
