import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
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
