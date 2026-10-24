import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, test } from "vitest";

import { css, elementStyles, theme } from "@/css-engine";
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
        cssOverrides={{ color: theme.colors.tertiaryFillColor, ":hover": { outlineColor: theme.colors.tertiaryFillColor } }}
      >
        Save
      </Button>
    ));
    const classes = classesOf(getByRole("button"));

    expect(classes).toContain(css({ color: theme.colors.tertiaryFillColor }));
    expect(classes).not.toContain(css({ color: theme.colors.primaryFillColor }));
    expect(classes).toContain(css({ ":hover": { outlineColor: theme.colors.tertiaryFillColor } }));
    expect(classes).not.toContain(css({ ":hover": { outlineColor: theme.colors.primaryFillColor } }));
    // Overriding ":hover" leaves ":focus-visible" alone.
    expect(classes).toContain(css({ ":focus-visible": { outlineColor: theme.colors.primaryFillColor } }));
  });

  // The disabled styles set ":disabled" backgroundColor, and the loading styles set the ":disabled" background
  // shorthand later, so the shorthand replaces it.
  test("a loading button's disabled background replaces the disabled background color", () => {
    const { getByRole } = render(() => <Button variant="primary" isLoading>Save</Button>);
    const classes = classesOf(getByRole("button"));

    expect(classes).toContain(css({ ":disabled": { background: "linear-gradient(currentColor 0 0) 0 100%/0% 3px no-repeat" } }));
    expect(classes.filter(cls => cls.startsWith("disabled__backgroundColor_"))).toEqual([]);
    // The rest of the disabled styles still apply.
    expect(classes).toContain(css({ ":disabled": { color: elementStyles.disabledStyles.color } }));
  });

  test("a width prop and a cssOverrides width keep the override", () => {
    const { getByRole } = render(() => (
      <Button variant="primary" width="100%" cssOverrides={{ width: "auto" }}>Save</Button>
    ));
    const classes = classesOf(getByRole("button"));

    expect(classes).toContain(css({ width: "auto" }));
    expect(classes).not.toContain(css({ width: "100%" }));
  });
});
