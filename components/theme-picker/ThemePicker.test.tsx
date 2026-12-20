import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, describe, expect, test } from "vitest";

import { themeTriggerName } from "./theme-test-helpers.test";
import { ThemePicker } from "./ThemePicker";

// The OS is light here, from the default matchMedia in vitest-setup.ts.
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

function renderPicker() {
  const result = render(() => <ThemePicker />);
  flush();
  const trigger = result.getByRole("button", { name: themeTriggerName });
  return { ...result, trigger };
}

function openMenu(trigger: HTMLElement) {
  fireEvent.click(trigger);
  flush();
}

describe("<ThemePicker />", () => {
  test("the menu is closed at first, and the trigger says so", () => {
    const { trigger, queryByRole } = renderPicker();
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(queryByRole("menu")).toBeNull();
  });

  // aria-controls must name an element in the DOM, and the closed menu is not rendered.
  test("aria-controls names the menu while it is open, and is absent while it is closed", () => {
    const { trigger, getByRole } = renderPicker();
    expect(trigger).not.toHaveAttribute("aria-controls");
    openMenu(trigger);
    expect(trigger).toHaveAttribute("aria-controls", getByRole("menu").id);
    fireEvent.keyDown(getByRole("menu"), { key: "Escape" });
    flush();
    expect(trigger).not.toHaveAttribute("aria-controls");
  });

  test("opening the menu lists System, Light, and Dark, checks the current choice, and focuses it", () => {
    const { trigger, getByRole, getAllByRole } = renderPicker();
    openMenu(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(getByRole("menu")).toBeInTheDocument();
    expect(getAllByRole("menuitemradio").map((item) => item.textContent)).toEqual(["System", "Light", "Dark"]);
    const system = getByRole("menuitemradio", { name: "System" });
    expect(system).toHaveAttribute("aria-checked", "true");
    expect(getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("aria-checked", "false");
    expect(system).toHaveFocus();
  });

  test("ArrowDown and ArrowUp move focus and wrap, and Home and End jump to the ends", () => {
    const { trigger, getByRole } = renderPicker();
    openMenu(trigger);
    const menu = getByRole("menu");
    const light = getByRole("menuitemradio", { name: "Light" });
    const dark = getByRole("menuitemradio", { name: "Dark" });
    const system = getByRole("menuitemradio", { name: "System" });

    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(light).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(dark).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(light).toHaveFocus();
    fireEvent.keyDown(menu, { key: "End" });
    expect(dark).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(system).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(dark).toHaveFocus();
    fireEvent.keyDown(menu, { key: "Home" });
    expect(system).toHaveFocus();
  });

  test("Escape closes the menu and returns focus to the trigger", () => {
    const { trigger, getByRole, queryByRole } = renderPicker();
    openMenu(trigger);
    fireEvent.keyDown(getByRole("menu"), { key: "Escape" });
    flush();
    expect(queryByRole("menu")).toBeNull();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });

  test("clicking the trigger again closes the menu", () => {
    const { trigger, queryByRole } = renderPicker();
    openMenu(trigger);
    expect(queryByRole("menu")).not.toBeNull();
    fireEvent.pointerDown(trigger);
    fireEvent.click(trigger);
    flush();
    expect(queryByRole("menu")).toBeNull();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  test("Tab closes the menu", () => {
    const { trigger, getByRole, queryByRole } = renderPicker();
    openMenu(trigger);
    fireEvent.keyDown(getByRole("menu"), { key: "Tab" });
    flush();
    expect(queryByRole("menu")).toBeNull();
  });

  test("a click outside closes the menu, and a click inside does not", () => {
    const { trigger, getByRole, queryByRole } = renderPicker();
    openMenu(trigger);
    fireEvent.pointerDown(getByRole("menu"));
    flush();
    expect(getByRole("menu")).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    flush();
    expect(queryByRole("menu")).toBeNull();
  });

  test("choosing an item closes the menu, returns focus to the trigger, and renames the trigger and swaps its icon", () => {
    const { trigger, getByRole, queryByRole } = renderPicker();
    expect(trigger).toHaveAccessibleName("Theme: System (light)");
    const systemIcon = trigger.innerHTML;
    openMenu(trigger);
    fireEvent.click(getByRole("menuitemradio", { name: "Light" }));
    flush();
    expect(queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAccessibleName("Theme: Light");
    expect(trigger.querySelector("svg")).not.toBeNull();
    expect(trigger.innerHTML).not.toBe(systemIcon);
  });
});
