import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, describe, expect, test, vi } from "vitest";

import { css, theme } from "@/design-engine";
import { CurrencyInput } from "./CurrencyInput";

afterEach(cleanup);

const classesOf = (el: HTMLElement) => el.className.split(" ");

// Renders a CurrencyInput whose value follows onValueChange, the way a parent would use it.
function renderControlled(initialValue: number, extraProps: { onValueChange?: (value: number) => void } = {}) {
  const [value, setValue] = createSignal(initialValue);
  const onValueChange = vi.fn((next: number) => {
    setValue(next);
    extraProps.onValueChange?.(next);
  });
  const result = render(() => <CurrencyInput label="Price" value={value()} onValueChange={onValueChange} />);
  const input = result.getByLabelText("Price") as HTMLInputElement;
  return { ...result, input, value, onValueChange };
}

function focus(input: HTMLInputElement) {
  input.focus();
  flush();
}

function type(input: HTMLInputElement, text: string) {
  fireEvent.input(input, { target: { value: text } });
  flush();
}

function blur(input: HTMLInputElement) {
  input.blur();
  flush();
}

describe("<CurrencyInput />", () => {
  test("shows the formatted value when it doesn't have focus", () => {
    const { input } = renderControlled(123456);

    expect(input.value).toBe("$1,234.56");
  });

  test("shows the plain amount on focus and selects it", () => {
    const { input } = renderControlled(123456);
    focus(input);

    expect(input.value).toBe("1234.56");
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("1234.56".length);
  });

  test("commits on blur without losing a cent", () => {
    const { input, onValueChange } = renderControlled(0);
    focus(input);
    type(input, "0.29");
    blur(input);

    expect(onValueChange).toHaveBeenCalledWith(29);
    expect(input.value).toBe("$0.29");
  });

  test("commits 0 when the field is empty", () => {
    const { input, onValueChange } = renderControlled(1234);
    focus(input);
    type(input, "");
    blur(input);

    expect(onValueChange).toHaveBeenCalledWith(0);
    expect(input.value).toBe("$0.00");
  });

  test("keeps the old value when the text isn't an amount", () => {
    const { input, onValueChange } = renderControlled(1234);
    focus(input);
    type(input, "abc");
    blur(input);

    expect(onValueChange).not.toHaveBeenCalled();
    expect(input.value).toBe("$12.34");
  });

  test("Escape cancels the edit and leaves the field", () => {
    const { input, onValueChange } = renderControlled(1234);
    focus(input);
    type(input, "99");
    fireEvent.keyDown(input, { key: "Escape" });
    flush();

    expect(document.activeElement).not.toBe(input);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(input.value).toBe("$12.34");
  });

  test("Enter saves the edit and leaves the field", () => {
    const { input, onValueChange } = renderControlled(1234);
    focus(input);
    type(input, "5.5");
    fireEvent.keyDown(input, { key: "Enter" });
    flush();

    expect(onValueChange).toHaveBeenCalledWith(550);
    expect(document.activeElement).not.toBe(input);
    expect(input.value).toBe("$5.50");
  });

  test("doesn't call onValueChange when the value didn't change", () => {
    const { input, onValueChange } = renderControlled(1234);
    focus(input);
    blur(input);

    expect(onValueChange).not.toHaveBeenCalled();
  });

  test("uses the currency's minor unit", () => {
    const { getByRole } = render(() => <CurrencyInput aria-label="Price" value={500} currency="JPY" />);
    const input = getByRole("textbox") as HTMLInputElement;

    expect(input.value).toBe("¥500");
    focus(input);
    expect(input.value).toBe("500");
  });

  test("shows a numeric keypad on phones", () => {
    const { input } = renderControlled(0);

    expect(input.getAttribute("inputmode")).toBe("decimal");
    expect(input.type).toBe("text");
  });

  test("works with aria-label and no visible label", () => {
    const { container, getByLabelText } = render(() => <CurrencyInput aria-label="Price" value={0} />);

    expect(container.querySelector("label")).toBeNull();
    expect(getByLabelText("Price")).toBeInstanceOf(HTMLInputElement);
  });

  test("describes the field with the currency name, the description, the error, and the parent's ids", () => {
    const { getByLabelText, getByText } = render(() => (
      <CurrencyInput label="Price" description="Before tax" error="Required" aria-describedby="hint" value={0} />
    ));
    const describedBy = getByLabelText("Price").getAttribute("aria-describedby")!.split(" ");

    expect(describedBy).toContain("hint");
    expect(describedBy).toContain(getByText("US Dollar").id);
    expect(describedBy).toContain(getByText("Before tax").id);
    expect(describedBy).toContain(getByText("Required").id);
  });

  test("marks the field invalid only while there is an error", () => {
    const [error, setError] = createSignal<string | undefined>("Required");
    const { getByLabelText, queryByText } = render(() => (
      <CurrencyInput label="Price" error={error()} value={0} />
    ));
    const input = getByLabelText("Price");

    expect(input.getAttribute("aria-invalid")).toBe("true");
    setError(undefined);
    flush();
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(queryByText("Required")).toBeNull();
  });

  test("calls the parent's onFocus and onBlur", () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const { getByRole } = render(() => (
      <CurrencyInput aria-label="Price" value={0} onFocus={onFocus} onBlur={onBlur} />
    ));
    const input = getByRole("textbox") as HTMLInputElement;
    focus(input);
    blur(input);

    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  test("cssOverrides beat the field styles", () => {
    const { getByRole } = render(() => (
      <CurrencyInput aria-label="Price" value={0} cssOverrides={{ color: theme.colors.mutedTextColor }} />
    ));
    const classes = classesOf(getByRole("textbox"));

    expect(classes).toContain(css({ color: theme.colors.mutedTextColor }));
    expect(classes).not.toContain(css({ color: theme.colors.fieldTextColor }));
  });
});
