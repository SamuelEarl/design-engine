import { createSignal, flush, untrack } from "solid-js";
import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, test } from "vitest";

import { css, theme } from "@/design-engine";
import { RadioButton } from "./RadioButton";

afterEach(cleanup);

describe("<RadioButton />", () => {
  test("the label defaults to the value", () => {
    const { getByLabelText } = render(() => <RadioButton name="size" value="Small" />);

    expect(getByLabelText("Small")).toHaveProperty("type", "radio");
  });

  test("clicking the label text selects the radio button and calls onChange", () => {
    const [size, setSize] = createSignal("sm");
    const { getByLabelText, getByText } = render(() => (
      <>
        <RadioButton name="size" value="sm" label="Small" checked={size() === "sm"} onChange={() => setSize("sm")} />
        <RadioButton name="size" value="lg" label="Large" checked={size() === "lg"} onChange={() => setSize("lg")} />
      </>
    ));

    fireEvent.click(getByText("Large"));
    // Solid 2.0 holds signal writes until a flush.
    flush();

    expect(untrack(size)).toBe("lg");
    expect(getByLabelText("Large")).toHaveProperty("checked", true);
    expect(getByLabelText("Small")).toHaveProperty("checked", false);
  });

  test("a disabled radio button dims its label", () => {
    const { getByLabelText, getByText } = render(() => <RadioButton name="size" value="sm" label="Small" disabled />);

    expect(getByLabelText("Small")).toHaveProperty("disabled", true);
    expect(getByText("Small").className.split(" ")).toContain(css({ color: theme.colors.disabledTextColor }));
  });

  test("cssOverrides go on the label", () => {
    const { getByText } = render(() => (
      <RadioButton name="size" value="sm" label="Small" cssOverrides={{ marginBottom: theme.sizes[4] }} />
    ));

    expect(getByText("Small").className.split(" ")).toContain(css({ marginBottom: theme.sizes[4] }));
  });

  test("the dot has no transition for reduced-motion users", () => {
    const { getByLabelText } = render(() => <RadioButton name="size" value="sm" label="Small" />);

    expect(getByLabelText("Small").className.split(" ")).toContain(
      css({ "&::before": { "@reducedMotion": { transition: "none" } } }),
    );
  });
});
