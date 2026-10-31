/**
 * Returns the number of decimal places a currency uses, such as 2 for USD and 0 for JPY. Currency amounts are stored as integers in the currency's minor unit (cents for USD, yen for JPY), so this is the power of 10 that converts between the stored integer and the displayed amount.
 */
export function getCurrencyFractionDigits(locale = "en-US", currency = "USD") {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

/**
 * Currency amounts are stored as integers in the currency's minor unit (cents for USD). The frontend will display the integer amounts as decimals. This function takes an integer value, divides it by the minor units per major unit (100 for USD) to convert it to the correct decimal value, and returns a string that is formatted as currency, which includes the currency symbol (such as $) and the currency's decimal places.
 * @param {number} integerValue - An integer representing the amount in minor units, such as cents.
 * @returns A string formatted as currency.
 */
export function formatIntegerToCurrency(integerValue: number, locale = "en-US", currency = "USD") {
  // If the integerValue is passed to the `format()` method, then the `format()` method will add a decimal point and two zeros at the end and return that value. That returned value would be the dollar amount multiplied by 100 instead of the cents amount expressed as a decimal. So it is necessary to convert the integer value (i.e. the value in cents) to the decimal value (i.e. the value in dollars and cents) before passing it to the `format()` method.
  const decimalValue = integerValue / 10 ** getCurrencyFractionDigits(locale, currency);
  return new Intl.NumberFormat(locale, { style: "currency", currency: currency }).format(decimalValue);
}

/**
 * Converts the text a user typed, such as "1,234.56" or "$1,234.56", to an integer in the currency's minor unit, such as 123456 cents. It reads the decimal and group separators from the locale, so "1.234,56" works for `de-DE`.
 * @returns The integer amount, 0 for empty text, or `null` for text that isn't a number or is negative.
 */
export function parseCurrencyToInteger(text: string, locale = "en-US", currency = "USD"): number | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return 0;
  }

  // 1234567.8 has both a group separator and a decimal separator in every locale. Some locales, such as `es`, leave out the group separator below 10,000.
  const parts = new Intl.NumberFormat(locale, { style: "currency", currency }).formatToParts(1234567.8);
  const decimalSeparator = parts.find((part) => part.type === "decimal")?.value ?? ".";
  const groupSeparator = parts.find((part) => part.type === "group")?.value ?? ",";
  const currencySymbol = parts.find((part) => part.type === "currency")?.value ?? "";

  // Remove the currency symbol, the currency code, the group separators, and all whitespace. Some locales, such as `fr-FR`, use a narrow no-break space as the group separator, but users type a regular space.
  let normalized = trimmed;
  for (const remove of [currencySymbol, currency, groupSeparator]) {
    if (remove) {
      normalized = normalized.split(remove).join("");
    }
  }
  normalized = normalized.replace(/\s/g, "").replace(decimalSeparator, ".");

  // Only digits with one optional decimal point are left in valid text. This rejects letters, a second decimal point, and a minus sign.
  const match = /^(\d*)(?:\.(\d*))?$/.exec(normalized);
  if (!match || (match[1] === "" && !match[2])) {
    return null;
  }

  // Do the math on the digit strings instead of multiplying a float by 100, because 0.29 * 100 is 28.999999999999996.
  const digits = getCurrencyFractionDigits(locale, currency);
  const fraction = (match[2] ?? "").padEnd(digits + 1, "0");
  const roundUp = Number(fraction[digits]) >= 5 ? 1 : 0;
  const integerValue = Number(match[1] || "0") * 10 ** digits + Number(fraction.slice(0, digits) || "0") + roundUp;

  return Number.isSafeInteger(integerValue) ? integerValue : null;
}
