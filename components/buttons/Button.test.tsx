import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, test } from "vitest";

import { css, elementStyles, theme } from "@/design-engine";
import { Button } from "./Button";

afterEach(cleanup);

const classesOf = (el: HTMLElement) => el.className.split(" ");

describe("<Button />", () => {
  test("a hollow button gets only the transparent background class", () => {
    const { getByRole } = render(() => <Button variant="primary" hollow>Save</Button>);
    const classes = classesOf(getByRole("button"));

    expect(classes).toContain(css({ backgroundColor: "transparent" }));
    expect(classes).not.toContain(css({ backgroundColor: theme.colors.primaryFillColor }));
  });

  test("cssOverrides beat the variant styles", () => {
    const { getByRole } = render(() => (
      <Button
        variant="primary"
        hollow
        cssOverrides={{ color: theme.colors.tertiaryFillColor, "&:hover": { outlineColor: theme.colors.tertiaryFillColor } }}
      >
        Save
      </Button>
    ));
    const classes = classesOf(getByRole("button"));

    expect(classes).toContain(css({ color: theme.colors.tertiaryFillColor }));
    expect(classes).not.toContain(css({ color: theme.colors.primaryFillColor }));
    expect(classes).toContain(css({ "&:hover": { outlineColor: theme.colors.tertiaryFillColor } }));
    expect(classes).not.toContain(css({ "&:hover": { outlineColor: theme.colors.primaryFillColor } }));
    // Overriding "&:hover" leaves "&:focus-visible" alone.
    expect(classes).toContain(css({ "&:focus-visible": { outlineColor: theme.colors.primaryFillColor } }));
  });

  // The loading styles set "&:disabled" background longhands, so the disabled background color stays and
  // the animated loading line draws on top of it.
  test("a loading button keeps the disabled styles and adds the loading line", () => {
    const { getByRole } = render(() => <Button variant="primary" isLoading>Save</Button>);
    const button = getByRole("button") as HTMLButtonElement;
    const classes = classesOf(button);

    expect(button.disabled).toBe(true);
    expect(classes).toContain(css({ "&:disabled": { backgroundColor: elementStyles.disabledStyles.backgroundColor } }));
    expect(classes).toContain(css({ "&:disabled": { color: elementStyles.disabledStyles.color } }));
    expect(classes).toContain(css({ "&:disabled": { backgroundImage: "linear-gradient(currentColor 0 0)" } }));
    expect(classes).toContain(css({ "&:disabled": { backgroundSize: "0% 3px" } }));
    expect(classes).toContain(css({ "&:disabled": { animation: "loading-line 2s linear infinite" } }));
  });

  test("a width prop and a cssOverrides width keep the override", () => {
    const { getByRole } = render(() => (
      <Button variant="primary" width="100%" cssOverrides={{ width: "auto" }}>Save</Button>
    ));
    const classes = classesOf(getByRole("button"));

    expect(classes).toContain(css({ width: "auto" }));
    expect(classes).not.toContain(css({ width: "100%" }));
  });

  test("the outline has no transition for reduced-motion users", () => {
    const { getByRole } = render(() => <Button variant="primary">Save</Button>);

    expect(classesOf(getByRole("button"))).toContain(css({ "@reducedMotion": { transition: "none" } }));
  });
});
