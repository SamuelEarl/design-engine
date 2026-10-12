import { theme } from "./theme";

const { colors, sizes } = theme;

export const base = {
  html: {
    // Set the base font size on the html tag to ensure that the `sizes` values use a 16px base value.
    // Setting the base font size on the html tag will change the root size, so everything that is expressed in `rem` will scale with it.
    fontSize: sizes.baseFontSize,
  },
  body: {
    backgroundColor: colors.canvas.background,
    fontFamily: theme.fontFamily.body,
    fontSize: sizes["100%"],
    lineHeight: sizes[6],
    color: colors.text,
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
      backgroundColor: canvas.backgroundColor,
    },
    "&::-webkit-scrollbar-thumb": {
      backgroundColor: colors.tertiary.base,
    },
    "&::-webkit-scrollbar-thumb:hover": {
      backgroundColor: `color-mix(in srgb, ${colors.tertiary.base}, white 20%)`,
      cursor: "pointer",
    },
  },
  "h1, h2, h3, h4, h5, h6": {
    marginBottom: sizes.base,
    fontFamily: canvas.fonts.family.heading,
    // TODO: I might use a slightly darker color for the headings. But I also might try a different fontFamily entirely.
    color: colors.slate[950],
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
    margin: {
      y: sizes[4],
      x: sizes[0],
    },
    paddingLeft: sizes[8],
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
    margin: {
      y: sizes[8],
      x: sizes[0],
    },
    border: theme.borderNone,
    borderTop: canvas.border,
  },
  // <pre> or triple backticks.
  "pre, code": {
    fontFamily: canvas.fonts.family.monospace,
    lineHeight: sizes[7],
    borderRadius: canvas.borderRadius.base,
    backgroundColor: canvas.backgroundColor,
  },
  pre: {
    padding: sizes[2],
    marginBottom: sizes[4],
    overflowX: "auto",
  },
  // <code> or single backticks.
  code: { 
    padding: {
      y: sizes[0],
      x: sizes["0.5"],
    },
  },
  
};


const tables = {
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
    borderBottom: canvas.border,
  },
  "tbody tr:last-child": {
    borderBottom: "none",
  },
  th:  {
    padding: {
      y: sizes[2],
      x: sizes[6],
    },
    textAlign: "left",
    verticalAlign: "top",
  },
  td: {
    padding: {
      y: sizes[2],
      x: sizes[6],
    },
    textAlign: "left",
    verticalAlign: "top",
  },
};

export const global = {
  ...base,
  ...tables,
};
