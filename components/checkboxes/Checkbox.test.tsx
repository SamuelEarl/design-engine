import { createSignal, flush, untrack } from "solid-js";
import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, test } from "vitest";

import { css, theme } from "@/design-engine";
import { Checkbox } from "./Checkbox";

afterEach(cleanup);

describe("<Checkbox />", () => {
  test("the label names the checkbox", () => {
    const { getByLabelText } = render(() => <Checkbox name="terms" label="Accept terms" />);

    expect(getByLabelText("Accept terms")).toHaveProperty("type", "checkbox");
  });

  test("clicking the label text toggles the checkbox and calls onChange", () => {
    const [accepted, setAccepted] = createSignal(false);
    const { getByLabelText, getByText } = render(() => (
      <Checkbox
        label="Accept terms"
        checked={accepted()}
        onChange={(event) => setAccepted(event.currentTarget.checked)}
      />
    ));

    fireEvent.click(getByText("Accept terms"));
    // Solid 2.0 holds signal writes until a flush.
    flush();

    expect(untrack(accepted)).toBe(true);
    expect(getByLabelText("Accept terms")).toHaveProperty("checked", true);
  });

  test("indeterminate sets the DOM property", () => {
    const [mixed, setMixed] = createSignal(true);
    const { getByLabelText } = render(() => <Checkbox label="Select all" indeterminate={mixed()} />);

    expect(getByLabelText("Select all")).toHaveProperty("indeterminate", true);

    setMixed(false);
    flush();

    expect(getByLabelText("Select all")).toHaveProperty("indeterminate", false);
  });

  test("a disabled checkbox dims its label", () => {
    const { getByLabelText, getByText } = render(() => <Checkbox label="Accept terms" disabled />);

    expect(getByLabelText("Accept terms")).toHaveProperty("disabled", true);
    expect(getByText("Accept terms").className.split(" ")).toContain(css({ color: theme.colors.disabledTextColor }));
  });

  test("cssOverrides go on the label", () => {
    const { getByText } = render(() => (
      <Checkbox label="Accept terms" cssOverrides={{ marginBottom: theme.sizes[4] }} />
    ));

    expect(getByText("Accept terms").className.split(" ")).toContain(css({ marginBottom: theme.sizes[4] }));
  });

  test("the checkmark has no transition for reduced-motion users", () => {
    const { getByLabelText } = render(() => <Checkbox label="Accept terms" />);

    expect(getByLabelText("Accept terms").className.split(" ")).toContain(
      css({ "&::before": { "@reducedMotion": { transition: "none" } } }),
    );
  });
});
