// A style module for vite-plugin.test.ts. Its name doesn't match *.styles.ts, so the real build never loads it.
// Each style has an invalid value, so every build that loads this file fails validation.
export const badStyle = { width: "10pxx" };

export const badGroup = { md: { height: "5emm" } };
