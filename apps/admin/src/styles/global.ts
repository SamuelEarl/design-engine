import { theme } from "./theme";

export const global = {
  html: {
    // Set the base font size on the html tag to ensure that the `sizes` values use a 16px base value.
    // Setting the base font size on the html tag will change the root size, so everything that is expressed in `rem` will scale with it.
    fontSize: "16px",
  },
  body: {
    backgroundColor: theme.canvas.background,
    fontFamily: theme.canvas.fonts.family.body,
    fontSize: "100%",
    lineHeight: theme.sizes[6],
    color: theme.canvas.fonts.colors.body,
    fontWeight: "normal",
    scrollBehavior: "smooth",
    // Reserves space for the scrollbar so 100vw and the page content don't shift when a scrollbar appears.
    scrollbarGutter: "stable",
    // For bookmark links: Put some margin above every section with an `id` attribute so the headings don't get hidden behind the header when a user clicks on a bookmark link.
    "& [id]": {
      // TODO: If you change the height of the header (mostly for desktop screens), then set the first value in this calc() function to match the height of your header.
      scrollMarginTop: "calc(60px + 15px)",
    },
    // -----------------
    // Scrollbar styles
    // -----------------
    "&::-webkit-scrollbar": {
      width: "7px",
    },
    "&::-webkit-scrollbar-track": {
      backgroundColor: theme.canvas.background,
    },
    "&::-webkit-scrollbar-thumb": {
      backgroundColor: theme.colors.tertiary,
    },
    "&::-webkit-scrollbar-thumb:hover": {
      backgroundColor: `color-mix(in srgb, ${theme.colors.tertiary}, white 20%)`,
      cursor: "pointer",
    },
  },
  "h1, h2, h3, h4, h5, h6": {
    marginBottom: theme.sizes.base,
    fontFamily: theme.canvas.fonts.family.heading,
    color: theme.canvas.fonts.colors.heading,
    fontWeight: "bold",
  },
  h1: { fontSize: theme.sizes[10], lineHeight: theme.sizes[12],
  h2: { fontSize: theme.sizes[8], lineHeight: theme.sizes[10],
  h3: { fontSize: theme.sizes[6], lineHeight: theme.sizes[8],
  h4: { fontSize: theme.sizes[4], lineHeight: theme.sizes[6],
  p:  { marginBottom: "{sizes.4}" },
  "ul, ol": {
    listStylePosition: "outside",
    // This margin style will keep the space between <li> elements equal, even if those <li> elements are nested.
    margin: "{sizes.4} 0",
    paddingLeft: "{sizes.8}",
  },
  ul: { listStyleType: "disc" },
  ol: { listStyleType: "decimal" },
  li: { marginBottom: "{sizes.4}" },
  br: {
    // Firefox adds a line-height to <br> tags, so this removes that.
    lineHeight: "0",
    marginBottom: "{sizes.4}",
  },
  hr: {
    margin: "{sizes.8} 0",
    border: "none",
    borderTop: "{borders.fields.default}",
  },
  // <pre> or triple backticks.
  "pre, code": {
    fontFamily: "{fonts.monospace}",
    lineHeight: "{sizes.7}",
    borderRadius: "{radii.default}",
    backgroundColor: "{colors.fields.background.DEFAULT}",
  },
  pre: {
    padding: "{sizes.2}",
    marginBottom: "{sizes.4}",
    overflowX: "auto",
  },
  // <code> or single backticks.
  code: { padding: "0 {sizes.0.5}" },
  // -------------
  // Table styles
  // -------------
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
    borderBottom: "{borders.fields.default}",
  },
  "tbody tr:last-child": {
    borderBottom: "none",
  },
  "th, td": {
    padding: "{sizes.2} {sizes.6}",
    textAlign: "left",
    verticalAlign: "top",
  },
};
