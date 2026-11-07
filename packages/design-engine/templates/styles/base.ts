import { theme } from "./theme";
import type { BaseStyles } from "@thega/design-engine";

const { colors, sizes } = theme;

export const base = {
  html: {
    // Set the base font size on the html tag to ensure that the `sizes` values use a 16px base value.
    // Setting the base font size on the html tag will change the root size, so everything that is expressed in `rem` will scale with it.
    fontSize: sizes.baseFontSize,
  },
  body: {
    backgroundColor: colors.canvasBackgroundColor,
    fontFamily: theme.fontFamilies.body,
    fontSize: "100%",
    lineHeight: sizes[6],
    color: colors.textColor,
    fontWeight: "normal",
    scrollBehavior: "smooth",
    // Reserves space for the scrollbar so 100vw and the page content don't shift when a scrollbar appears.
    scrollbarGutter: "stable",
    // For bookmark links: Put some margin above every section with an `id` attribute so the headings don't get hidden behind the header when a user clicks on a bookmark link.
    "& [id]": {
      // TODO: If you change the height of the header (mostly for desktop screens), then set the first value in this calc() function to match the height of your header.
      scrollMarginTop: `calc(${sizes[15]} + ${sizes.base})`,
    },
  },
  // -----------------
  // Scrollbar styles
  // -----------------
  // These use `*` instead of `body` so they also style elements that scroll on their own, such as the sidebar nav list.
  "*": {
    "&::-webkit-scrollbar": {
      width: sizes[2],
    },
    "&::-webkit-scrollbar-track": {
      backgroundColor: "transparent",
    },
    "&::-webkit-scrollbar-thumb": {
      backgroundColor: colors.scrollbarThumbColor,
    },
    "&::-webkit-scrollbar-thumb:hover": {
      backgroundColor: colors.scrollbarThumbHoverColor,
      cursor: "pointer",
    },
  },
  "h1, h2, h3, h4, h5, h6": {
    marginBottom: sizes.base,
    fontFamily: theme.fontFamilies.heading,
    // TODO: I might use a slightly darker color for the headings. But I also might try a different fontFamily entirely.
    color: colors.headingColor,
    fontWeight: "bold",
  },
  h1: { fontSize: sizes[10], lineHeight: sizes[12] },
  h2: { fontSize: sizes[8], lineHeight: sizes[10] },
  h3: { fontSize: sizes[6], lineHeight: sizes[8] },
  h4: { fontSize: sizes[4], lineHeight: sizes[6] },
  p:  { marginBottom: sizes[4] },
  "ul, ol": {
    listStylePosition: "outside",
    // This margin style will keep the space between <li> elements equal, even if those <li> elements are nested.
    marginBlock: sizes[4],
    marginInline: sizes[0],
    paddingInlineStart: sizes[8],
  },
  ul: { listStyleType: "disc" },
  ol: { listStyleType: "decimal" },
  li: { marginBottom: sizes[4] },
  br: {
    // Firefox adds a line-height to <br> tags, so this removes that.
    lineHeight: sizes[0],
    marginBottom: sizes[4],
  },
  hr: {
    marginBlock: sizes[8],
    marginInline: sizes[0],
    border: "none",
    borderTop: theme.borders.surfaceInternalBorder,
  },
  // <pre> or triple backticks.
  // Without a monospace stack in the theme, <pre> and <code> keep the browser's monospace font.
  "pre, code": {
    ...(theme.fontFamilies.monospace ? { fontFamily: theme.fontFamilies.monospace } : {}),
    lineHeight: sizes[7],
    borderRadius: theme.borders.borderRadius,
    backgroundColor: colors.canvasBackgroundColor,
  },
  pre: {
    padding: sizes[2],
    marginBottom: sizes[4],
    overflowX: "auto",
  },
  // <code> or single backticks.
  code: {
    paddingBlock: sizes[0],
    paddingInline: sizes["0.5"],
  },
  // -------------------------------------------------
  // TABLE STYLES
  // I might extract these table styles out into a separate component, 
  // so I am keeping the styles separate here for now.
  // -------------------------------------------------
  // Usage: <div class="responsive-table">
  ".responsive-table": {
    width: "100%",
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
  },
  tr: {
    borderBottom: theme.borders.fieldBorder,
  },
  "tbody tr:last-child": {
    borderBottom: "none",
  },
  th:  {
    paddingBlock: sizes[2],
    paddingInline: sizes[6],
    textAlign: "left",
    verticalAlign: "top",
  },
  td: {
    paddingBlock: sizes[2],
    paddingInline: sizes[6],
    textAlign: "left",
    verticalAlign: "top",
  },
} satisfies BaseStyles;
