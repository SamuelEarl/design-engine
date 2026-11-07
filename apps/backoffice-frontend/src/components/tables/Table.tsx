import { createContext, createUniqueId, For, omit, useContext } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import {
  RiArrowsArrowDownLine,
  RiArrowsArrowLeftSLine,
  RiArrowsArrowRightSLine,
  RiArrowsArrowUpDownLine,
  RiArrowsArrowUpLine,
} from "solid-icons/ri";
import { css, elementStyles, theme, type StyleObject } from "@/design-engine";
import { Button } from "@/components/buttons/Button";
import { tableHeights } from "./Table.styles";

// Thin wrappers over the native table elements, in the spirit of MUI's Table components.
// `DataTable` builds on these. Use them directly for tables that don't fit a list of columns.

type Overridable = { cssOverrides?: StyleObject };

// What a <TableContainer> tells the cells inside it. Read through getters, so the cells track prop changes.
// Outside a container nothing is sticky.
type ContainerSettings = { readonly stickyHeader: boolean };
const ContainerContext = createContext<ContainerSettings>({ stickyHeader: false }, { name: "TableContainer" });

// What a <Table> tells its cells. Read through a getter, so the cells track prop changes.
export type TableDensity = "default" | "compact";
type TableSettings = { readonly density: TableDensity };
const TableContext = createContext<TableSettings>({ density: "default" }, { name: "Table" });

// Which section a cell is in. Only <th> cells in <thead> stick.
type Section = "head" | "body" | "foot";
const SectionContext = createContext<Section | null>(null, { name: "TableSection" });

// "style" is omitted because the container sets a custom height through a CSS variable in `style`.
export type TableContainerProps = Omit<ComponentProps<"div">, "class" | "style"> &
  Overridable & {
    // "fill-page" fills the page below a card heading, so the rows scroll inside the card and the page doesn't.
    // Any other value is a CSS height, such as "400px". Without one the container grows with its rows.
    height?: "fill-page" | string;
    // Keeps the column headers in view while the rows scroll. Defaults to true.
    stickyHeader?: boolean;
  };

// How to apply a `height` prop: which entry of `tableHeights` to use, and the `style` that sets a custom height.
// <TableContainer> and <DataTable> share it.
export function tableHeight(height: TableContainerProps["height"]) {
  if (height === undefined) return { kind: undefined, style: undefined };
  if (height === "fill-page") return { kind: "fill-page" as const, style: undefined };
  return { kind: "custom" as const, style: { "--table-height": height } };
}

// The scroll box around a <Table>. It scrolls vertically within its height, and horizontally when the table is wider.
export function TableContainer(props: TableContainerProps) {
  const rest = omit(props, "height", "stickyHeader", "cssOverrides", "children");
  const height = () => tableHeight(props.height);
  const settings: ContainerSettings = {
    get stickyHeader() {
      return props.stickyHeader ?? true;
    },
  };

  return (
    <div
      {...rest}
      class={css(
        { overflow: "auto" },
        height().kind && tableHeights[height().kind!],
        props.cssOverrides,
      )}
      style={height().style}
    >
      <ContainerContext value={settings}>{props.children}</ContainerContext>
    </div>
  );
}

const tableStyles = {
  width: "100%",
  // "separate" with no spacing looks like "collapse", but keeps cell borders attached to a sticky header.
  // With "collapse" the borders belong to the table, so they scroll away from the stuck header cells.
  borderCollapse: "separate",
  borderSpacing: "0",
} satisfies StyleObject;

export type TableProps = Omit<ComponentProps<"table">, "class"> &
  Overridable & {
    // "compact" uses less vertical padding in every cell, for dense lists. Defaults to "default".
    density?: TableDensity;
  };

export function Table(props: TableProps) {
  const rest = omit(props, "density", "cssOverrides", "children");
  const settings: TableSettings = {
    get density() {
      return props.density ?? "default";
    },
  };

  return (
    <table {...rest} class={css(tableStyles, props.cssOverrides)}>
      <TableContext value={settings}>{props.children}</TableContext>
    </table>
  );
}

export type TableHeadProps = Omit<ComponentProps<"thead">, "class"> & Overridable;

export function TableHead(props: TableHeadProps) {
  const rest = omit(props, "cssOverrides", "children");
  return (
    <thead {...rest} class={css(props.cssOverrides)}>
      <SectionContext value="head">{props.children}</SectionContext>
    </thead>
  );
}

export type TableBodyProps = Omit<ComponentProps<"tbody">, "class"> & Overridable;

export function TableBody(props: TableBodyProps) {
  const rest = omit(props, "cssOverrides", "children");
  return (
    <tbody {...rest} class={css(props.cssOverrides)}>
      <SectionContext value="body">{props.children}</SectionContext>
    </tbody>
  );
}

export type TableFooterProps = Omit<ComponentProps<"tfoot">, "class"> & Overridable;

// For summary rows, such as totals. Its header cells never stick.
export function TableFooter(props: TableFooterProps) {
  const rest = omit(props, "cssOverrides", "children");
  return (
    <tfoot {...rest} class={css(props.cssOverrides)}>
      <SectionContext value="foot">{props.children}</SectionContext>
    </tfoot>
  );
}

// The theme has no hover or selected colors, so both use the canvas color, which stands out on a card's surface.
const hoverRowStyles = { ":hover": { backgroundColor: theme.colors.canvasBackgroundColor } } satisfies StyleObject;
const selectedRowStyles = { backgroundColor: theme.colors.canvasBackgroundColor } satisfies StyleObject;

export type TableRowProps = Omit<ComponentProps<"tr">, "class"> &
  Overridable & {
    // Highlights the row under the pointer. Use it for clickable rows.
    hover?: boolean;
    // Highlights the row, for example while its checkbox is checked.
    selected?: boolean;
  };

export function TableRow(props: TableRowProps) {
  const rest = omit(props, "hover", "selected", "cssOverrides");
  return (
    <tr
      {...rest}
      class={css(props.hover && hoverRowStyles, props.selected && selectedRowStyles, props.cssOverrides)}
    />
  );
}

const cellStyles = {
  paddingInline: theme.sizes[4],
  verticalAlign: "top",
  borderBottom: theme.borders.surfaceInternalBorder,
} satisfies StyleObject;

// Lookup objects, because css() can't read a style value that is only known at runtime.
const densityStyles = {
  default: { paddingBlock: theme.sizes[2] },
  compact: { paddingBlock: theme.sizes[1] },
} satisfies Record<TableDensity, StyleObject>;

export type CellAlign = "left" | "right" | "center";
const alignStyles = {
  left: { textAlign: "left" },
  right: { textAlign: "right" },
  center: { textAlign: "center" },
} satisfies Record<CellAlign, StyleObject>;

// The surface background hides the rows that scroll under a stuck header, and the z-index keeps it above them.
const stickyHeaderCellStyles = {
  position: "sticky",
  top: "0",
  zIndex: "1",
  backgroundColor: theme.colors.surfaceBackgroundColor,
} satisfies StyleObject;

export type TableHeaderCellProps = Omit<ComponentProps<"th">, "class" | "scope" | "align"> &
  Overridable & {
    // "col" for a column header in <thead>, "row" for a row's first cell that names the row.
    scope: "col" | "row";
    // Defaults to "left". Use "right" for numbers, such as totals, so their digits line up.
    align?: CellAlign;
  };

export function TableHeaderCell(props: TableHeaderCellProps) {
  const rest = omit(props, "align", "cssOverrides");
  const table = useContext(TableContext);
  const container = useContext(ContainerContext);
  const section = useContext(SectionContext);
  const isStuck = () => container.stickyHeader && section === "head";

  return (
    <th
      {...rest}
      class={css(
        cellStyles,
        densityStyles[table.density],
        alignStyles[props.align ?? "left"],
        isStuck() && stickyHeaderCellStyles,
        props.cssOverrides,
      )}
    />
  );
}

export type TableCellProps = Omit<ComponentProps<"td">, "class" | "align"> &
  Overridable & {
    // Defaults to "left". Use "right" for numbers, such as totals, so their digits line up.
    align?: CellAlign;
  };

export function TableCell(props: TableCellProps) {
  const rest = omit(props, "align", "cssOverrides");
  const table = useContext(TableContext);

  return (
    <td
      {...rest}
      class={css(cellStyles, densityStyles[table.density], alignStyles[props.align ?? "left"], props.cssOverrides)}
    />
  );
}

const sortButtonStyles = {
  display: "inline-flex",
  alignItems: "center",
  gap: theme.sizes[1],
  padding: theme.sizes[0],
  border: "none",
  background: "none",
  color: "inherit",
  font: "inherit",
  textAlign: "inherit",
  cursor: "pointer",
} satisfies StyleObject;

// Dimmed while the column isn't sorted, so the sorted column stands out.
const unsortedIconStyles = { display: "inline-flex", opacity: "0.4" } satisfies StyleObject;

export type SortDirection = "asc" | "desc";

export type TableSortButtonProps = Omit<ComponentProps<"button">, "class" | "type"> &
  Overridable & {
    // The column's current sort direction, or false when the rows aren't sorted by this column.
    direction: SortDirection | false;
  };

// A sort toggle for the content of a column's <TableHeaderCell>.
// The header cell sets `aria-sort`, so screen readers announce the sort on the column, not on the button.
export function TableSortButton(props: TableSortButtonProps) {
  const rest = omit(props, "direction", "cssOverrides", "children");

  return (
    <button {...rest} type="button" class={css(sortButtonStyles, props.cssOverrides)}>
      {props.children}
      {props.direction === "asc" ? (
        <RiArrowsArrowUpLine size={16} aria-hidden="true" />
      ) : props.direction === "desc" ? (
        <RiArrowsArrowDownLine size={16} aria-hidden="true" />
      ) : (
        // The span carries the class, because solid-icons doesn't type `class` on its icons.
        <span aria-hidden="true" class={css(unsortedIconStyles)}>
          <RiArrowsArrowUpDownLine size={16} />
        </span>
      )}
    </button>
  );
}

const paginationStyles = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "flex-end",
  columnGap: theme.sizes[6],
  rowGap: theme.sizes[2],
  paddingBlock: theme.sizes[2],
  paddingInline: theme.sizes[4],
  borderTop: theme.borders.surfaceInternalBorder,
} satisfies StyleObject;

const rowsPerPageStyles = {
  display: "flex",
  alignItems: "center",
  gap: theme.sizes[2],
} satisfies StyleObject;

const selectStyles = {
  ...elementStyles.fieldStyles,
  paddingBlock: theme.sizes[1],
  paddingInline: theme.sizes[2],
} satisfies StyleObject;

// The base styles give every <p> a bottom margin, which would push the range off center.
const rangeStyles = { marginBottom: theme.sizes[0] } satisfies StyleObject;

const pageButtonsStyles = { display: "flex", gap: theme.sizes[2] } satisfies StyleObject;

// The paging state a page owns, and how to change it. createPagination() in DataTable.tsx makes one.
export type PaginationState = {
  // The current page, counting from 0.
  readonly page: number;
  readonly rowsPerPage: number;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rowsPerPage: number) => void;
  // The choices in the "Rows per page" select. Defaults to [25, 50, 100].
  readonly rowsPerPageOptions?: readonly number[];
};

export type TablePaginationProps = Omit<ComponentProps<"div">, "class" | "children"> &
  Overridable &
  PaginationState & {
    // The number of rows on every page together.
    count: number;
  };

export const defaultRowsPerPageOptions = [25, 50, 100] as const;

// The footer under a table that moves between pages. Put it outside the <TableContainer>, so it never scrolls away.
export function TablePagination(props: TablePaginationProps) {
  const rest = omit(
    props,
    "page",
    "rowsPerPage",
    "count",
    "onPageChange",
    "onRowsPerPageChange",
    "rowsPerPageOptions",
    "cssOverrides",
  );
  const selectId = createUniqueId();
  const firstRow = () => (props.count === 0 ? 0 : props.page * props.rowsPerPage + 1);
  const lastRow = () => Math.min(props.count, (props.page + 1) * props.rowsPerPage);
  const isFirstPage = () => props.page <= 0;
  const isLastPage = () => (props.page + 1) * props.rowsPerPage >= props.count;

  return (
    <div {...rest} class={css(paginationStyles, props.cssOverrides)}>
      <div class={css(rowsPerPageStyles)}>
        <label for={selectId}>Rows per page</label>
        <select
          id={selectId}
          class={css(selectStyles)}
          onChange={(event) => props.onRowsPerPageChange(Number(event.currentTarget.value))}
        >
          <For each={props.rowsPerPageOptions ?? defaultRowsPerPageOptions}>
            {(option) => (
              <option value={option} selected={option === props.rowsPerPage}>
                {option}
              </option>
            )}
          </For>
        </select>
      </div>
      <p aria-live="polite" class={css(rangeStyles)}>
        {firstRow()}–{lastRow()} of {props.count}
      </p>
      <div class={css(pageButtonsStyles)}>
        <Button
          variant="secondary"
          size="sm"
          aria-label="Previous page"
          disabled={isFirstPage()}
          onClick={() => props.onPageChange(props.page - 1)}
        >
          <RiArrowsArrowLeftSLine size={20} aria-hidden="true" />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          aria-label="Next page"
          disabled={isLastPage()}
          onClick={() => props.onPageChange(props.page + 1)}
        >
          <RiArrowsArrowRightSLine size={20} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}