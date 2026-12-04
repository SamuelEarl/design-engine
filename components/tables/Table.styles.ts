import type { StyleObject } from "@/design-engine";

// A style module (see "Style modules" in the design engine README), so other components can share it.

// The height of the page area below the page's <h1>, for height="fill-page". The numbers match the backoffice's
// layout (screen padding, mobile header and <h1>). Change them to fit your app's layout.
export const fillPageHeight = {
  // 100vh - (screen padding [top & bottom]) - (mobile header height) - (<h1> + margin top & bottom)
  height: "calc(100vh - 8px - 46px - 56px)",
  "@xl": {
    // 100vh - (screen padding [top & bottom]) - (<h1> + margin top & bottom)
    height: "calc(100vh - 16px - 56px)",
  },
} satisfies StyleObject;

// The styles for each kind of `height` prop on <TableContainer> and <DataTable>. tableHeight() in Table.tsx picks one.
// css() only takes values it can read at build time, so a custom height goes through the --table-height variable.
export const tableHeights = {
  "fill-page": fillPageHeight,
  custom: { height: "var(--table-height)" },
} satisfies Record<string, StyleObject>;
