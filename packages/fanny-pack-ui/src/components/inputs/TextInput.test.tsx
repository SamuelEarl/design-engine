import { cleanup, render } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, describe, expect, test } from "vitest";

import { css, theme } from "@/design-engine";
import { TextInput } from "./TextInput";

afterEach(cleanup);

const classesOf = (el: HTMLElement) => el.className.split(" ");

describe("<TextInput />", () => {
  test("a width prop and a cssOverrides width keep the override", () => {
    const { getByRole } = render(() => <TextInput width="100%" cssOverrides={{ width: "auto" }} />);
    const classes = classesOf(getByRole("textbox"));

    expect(classes).toContain(css({ width: "auto" }));
    expect(classes).not.toContain(css({ width: "100%" }));
  });

  test("cssOverrides beat the field styles", () => {
    const { getByRole } = render(() => <TextInput cssOverrides={{ color: theme.colors.mutedTextColor }} />);
    const classes = classesOf(getByRole("textbox"));

    expect(classes).toContain(css({ color: theme.colors.mutedTextColor }));
    expect(classes).not.toContain(css({ color: theme.colors.fieldTextColor }));
  });

  test("the label names the field", () => {
    const { getByLabelText } = render(() => <TextInput label="Customer name" />);

    expect(getByLabelText("Customer name")).toBeInstanceOf(HTMLInputElement);
  });

  test("works with aria-label and no visible label", () => {
    const { container, getByLabelText } = render(() => <TextInput aria-label="Search" />);

    expect(container.querySelector("label")).toBeNull();
    expect(getByLabelText("Search")).toBeInstanceOf(HTMLInputElement);
  });

  test("keeps the parent's id", () => {
    const { getByLabelText } = render(() => <TextInput id="customer-name" label="Customer name" />);

    expect(getByLabelText("Customer name").id).toBe("customer-name");
  });

  test("describes the field with the description, the error, and the parent's ids", () => {
    const { getByLabelText, getByText } = render(() => (
      <TextInput label="Name" description="As it appears on the invoice" error="Required" aria-describedby="hint" />
    ));
    const describedBy = getByLabelText("Name").getAttribute("aria-describedby")!.split(" ");

    expect(describedBy).toContain("hint");
    expect(describedBy).toContain(getByText("As it appears on the invoice").id);
    expect(describedBy).toContain(getByText("Required").id);
  });

  test("marks the field invalid only while there is an error", () => {
    const [error, setError] = createSignal<string | undefined>("Required");
    const { getByLabelText, queryByText } = render(() => <TextInput label="Name" error={error()} />);
    const input = getByLabelText("Name");

    expect(input.getAttribute("aria-invalid")).toBe("true");
    setError(undefined);
    flush();
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
    expect(queryByText("Required")).toBeNull();
  });
});
