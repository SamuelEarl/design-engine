import { createSignal, createUniqueId, flush, omit } from "solid-js";
import type { ComponentProps, JSX } from "@solidjs/web";
import { css, elementStyles, type StyleObject } from "@/design-engine";
import type { Width } from "@/components/types";
import { formatIntegerToCurrency, getCurrencyFractionDigits, parseCurrencyToInteger } from "@/components/utils";
import { FieldWrapper } from "@/components/field-wrappers/FieldWrapper";

const textAlignStyles = {
  start: { textAlign: "start" },
  end: { textAlign: "end" },
} satisfies Record<string, StyleObject>;

// Hides the currency name on screen but keeps it for screen readers.
const visuallyHiddenStyles = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: "0",
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  borderWidth: "0",
} satisfies StyleObject;

// "width" and "size" are omitted because the HTML <input> attributes conflict with our props of the same name.
// "class" and "style" are omitted because the component manages its own class via css().
// "type", "value", "inputmode", and the input and key handlers are omitted because the component sets them.
// "onFocus" and "onBlur" are redefined below as plain functions, because the component calls them after its own handlers.
type CurrencyInputProps = Omit<
  ComponentProps<"input">,
  | "width"
  | "size"
  | "class"
  | "style"
  | "children"
  | "type"
  | "value"
  | "inputmode"
  | "onInput"
  | "onChange"
  | "onKeyDown"
  | "onFocus"
  | "onBlur"
> & {
  // An integer in the currency's minor unit, such as cents for USD and yen for JPY.
  value: number;
  // Called with the new integer value when the user commits an edit with Enter or by leaving the field.
  onValueChange?: (value: number) => void;
  onFocus?: JSX.FocusEventHandler<HTMLInputElement, FocusEvent>;
  onBlur?: JSX.FocusEventHandler<HTMLInputElement, FocusEvent>;
  locale?: string;
  currency?: string;
  textAlign?: keyof typeof textAlignStyles;
  // The visible label. Without it, pass `aria-label` so screen readers can name the field.
  label?: JSX.Element;
  // Help text under the field.
  description?: JSX.Element;
  // An error message under the field. It also marks the field as invalid for screen readers.
  error?: JSX.Element;
  size?: keyof typeof elementStyles.fieldSizes;
  width?: Width;
  // Styles for the <input>.
  cssOverrides?: StyleObject;
};

export function CurrencyInput(props: CurrencyInputProps) {
  const rest = omit(
    props,
    "value",
    "onValueChange",
    "onFocus",
    "onBlur",
    "locale",
    "currency",
    "textAlign",
    "label",
    "description",
    "error",
    "size",
    "width",
    "cssOverrides",
    "id",
    "aria-describedby",
  );
  const currencyNameId = createUniqueId();
  // While the field has focus, it shows the draft (such as "1234.56") instead of the formatted value (such as "$1,234.56").
  const [editing, setEditing] = createSignal(false, { name: "currencyInputEditing" });
  const [draft, setDraft] = createSignal("", { name: "currencyInputDraft" });

  const locale = () => props.locale ?? "en-US";
  const currency = () => props.currency ?? "USD";

  // The amount without the currency symbol or group separators, with the locale's decimal separator, such as "1234.56".
  const formatForEditing = (integerValue: number) => {
    const digits = getCurrencyFractionDigits(locale(), currency());
    return new Intl.NumberFormat(locale(), {
      useGrouping: false,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(integerValue / 10 ** digits);
  };

  // Such as "US Dollar". Screen readers read it with the field, because the draft has no currency symbol.
  const currencyName = () => new Intl.DisplayNames([locale()], { type: "currency" }).of(currency());

  const displayedValue = () => (editing() ? draft() : formatIntegerToCurrency(props.value, locale(), currency()));

  // Parses the draft and calls onValueChange. Text that isn't a valid amount goes back to the last committed value.
  function commit() {
    const parsed = parseCurrencyToInteger(draft(), locale(), currency());
    if (parsed === null) {
      setDraft(formatForEditing(props.value));
      return;
    }
    if (parsed !== props.value) {
      props.onValueChange?.(parsed);
    }
    // Tidies the draft, such as "0.5" to "0.50".
    setDraft(formatForEditing(parsed));
  }

  const handleFocus: JSX.FocusEventHandler<HTMLInputElement, FocusEvent> = (event) => {
    setDraft(formatForEditing(props.value));
    setEditing(true);
    // Signal writes reach the DOM on a microtask. Flush them first, so select() selects the draft and not the formatted value.
    flush();
    event.currentTarget.select();
    props.onFocus?.(event);
  };

  const handleBlur: JSX.FocusEventHandler<HTMLInputElement, FocusEvent> = (event) => {
    commit();
    setEditing(false);
    props.onBlur?.(event);
  };

  const handleKeyDown: JSX.EventHandler<HTMLInputElement, KeyboardEvent> = (event) => {
    if (event.key === "Enter") {
      // Leaves the field, and handleBlur commits the edit. The Enter key still submits the form, and flush() makes the
      // parent's new value readable in its submit handler.
      event.currentTarget.blur();
      flush();
    }
    else if (event.key === "Escape") {
      // Cancels the edit, then leaves the field. handleBlur commits the restored draft, which matches the saved value,
      // so onValueChange doesn't run. flush() applies the restored draft first, because draft() returns the old text
      // until the write is flushed.
      setDraft(formatForEditing(props.value));
      flush();
      event.currentTarget.blur();
    }
  };

  return (
    <FieldWrapper
      id={props.id}
      label={props.label}
      description={props.description}
      error={props.error}
      describedBy={[props["aria-describedby"], currencyNameId].filter(Boolean).join(" ")}
    >
      {(control) => (
        <>
          <input
            {...control}
            {...rest}
            type="text"
            // Shows a number keypad with a decimal key on phones.
            inputmode="decimal"
            autocomplete="off"
            value={displayedValue()}
            onInput={(event) => setDraft(event.currentTarget.value)}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            class={css(
              elementStyles.fieldStyles,
              elementStyles.fieldSizes[props.size ?? "md"],
              textAlignStyles[props.textAlign ?? "end"],
              props.width && elementStyles.widthStyles[props.width],
              // Last, so a parent's override always wins.
              props.cssOverrides,
            )}
          />
          <span id={currencyNameId} class={css(visuallyHiddenStyles)}>
            {currencyName()}
          </span>
        </>
      )}
    </FieldWrapper>
  );
}
