import { createMemo, createSignal, createUniqueId, For, onSettled, Show } from "solid-js";
import { dynamic } from "@solidjs/web";
import { RiDeviceComputerLine, RiWeatherMoonLine, RiWeatherSunLine } from "solid-icons/ri";

import { css, theme } from "@/design-engine";
import { createThemePreference, type ThemeChoice } from "./theme-preference";

const { colors } = theme;

const themeOptions = [
  { value: "system", label: "System", icon: RiDeviceComputerLine },
  { value: "light", label: "Light", icon: RiWeatherSunLine },
  { value: "dark", label: "Dark", icon: RiWeatherMoonLine },
] satisfies { value: ThemeChoice; label: string; icon: typeof RiWeatherSunLine }[];

// The theme control in the nav. It is an icon button that shows the current mode and opens a menu with Light,
// Dark, and System. It follows the WAI-ARIA menu button pattern. Opening the menu focuses the checked item, the arrow keys and
// Home and End move focus, Escape closes it and returns focus to the button, and Tab or a click outside closes it.
export function ThemePicker() {
  const { choice, setChoice, systemMode } = createThemePreference();
  const [open, setOpen] = createSignal(false, { name: "themeMenuOpen" });
  const menuId = createUniqueId();

  let rootEl: HTMLDivElement | undefined;
  let triggerEl: HTMLButtonElement | undefined;
  let menuEl: HTMLDivElement | undefined;

  const current = createMemo(() => themeOptions.find((option) => option.value === choice())!, {
    name: "themeCurrentOption",
  });
  // dynamic() tracks its source and swaps the icon when the choice changes.
  const CurrentIcon = dynamic(() => current().icon);

  const label = () =>
    choice() === "system" ? `Theme: ${current().label} (${systemMode()})` : `Theme: ${current().label}`;

  const items = () => [...(menuEl?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])];

  function openMenu() {
    setOpen(true);
    // The menu is not in the DOM until the open state settles. onSettled runs the focus call after that.
    onSettled(() => items().find((item) => item.getAttribute("aria-checked") === "true")?.focus());
  }

  function closeMenu() {
    setOpen(false);
  }

  function closeMenuAndFocusTrigger() {
    closeMenu();
    triggerEl?.focus();
  }

  function choose(value: ThemeChoice) {
    setChoice(value);
    closeMenuAndFocusTrigger();
  }

  function onMenuKeyDown(event: KeyboardEvent) {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const focusAt = (next: number) => list[(next + list.length) % list.length]?.focus();
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusAt(index + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusAt(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusAt(0);
        break;
      case "End":
        event.preventDefault();
        focusAt(list.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        closeMenuAndFocusTrigger();
        break;
      case "Tab":
        closeMenu();
        break;
    }
  }

  onSettled(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (open() && !rootEl?.contains(event.target as Node)) closeMenu();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  });

  return (
    <div
      ref={rootEl}
      class={css({
        position: "relative",
        display: "inline-block",
      })}
    >
      <button
        ref={triggerEl}
        type="button"
        aria-label={label()}
        aria-haspopup="menu"
        aria-expanded={open() ? "true" : "false"}
        aria-controls={open() ? menuId : undefined}
        onClick={() => (open() ? closeMenu() : openMenu())}
        class={css({
          padding: theme.sizes[1],
          borderRadius: theme.borders.borderRadius,
          cursor: "pointer",
          fontSize: theme.sizes[5],
          "&:hover": {
            backgroundColor: theme.colors.canvasBackgroundColor,
            boxShadow: theme.boxShadows.button,
          },
        })}
      >
        <CurrentIcon aria-hidden="true" />
      </button>
      <Show when={open()}>
        <div
          ref={menuEl}
          id={menuId}
          role="menu"
          aria-label="Theme"
          onKeyDown={onMenuKeyDown}
          class={css({
            position: "absolute",
            bottom: "120%",
            right: "0",
            zIndex: "10",
            display: "flex",
            flexDirection: "column",
            minWidth: "9rem",
            marginTop: theme.sizes[1],
            padding: theme.sizes[1],
            backgroundColor: colors.surfaceBackgroundColor,
            border: theme.borders.surfaceWrapperBorder,
            borderRadius: theme.borders.borderRadius,
            boxShadow: theme.boxShadows.popup,
          })}>
          <For each={themeOptions}>
            {(option) => (
              <button
                type="button"
                role="menuitemradio"
                aria-checked={choice() === option.value ? "true" : "false"}
                tabindex={-1}
                class={css({
                  display: "flex",
                  alignItems: "center",
                  gap: theme.sizes[2],
                  paddingBlock: theme.sizes[2],
                  paddingInline: theme.sizes[3],
                  borderRadius: theme.borders.borderRadius,
                  cursor: "pointer",
                  color: colors.textColor,
                  fontWeight: `${choice() === option.value ? "bold" : "normal"}`,
                  textAlign: "left",
                  "&:hover": { 
                    backgroundColor: colors.canvasBackgroundColor, 
                  },
                  "&:focus-visible": { 
                    backgroundColor: colors.canvasBackgroundColor, 
                  },
                })}
                onClick={() => choose(option.value)}
              >
                <option.icon aria-hidden="true" />
                {option.label}
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
