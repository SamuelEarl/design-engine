import { createMemo, createSignal, createStore, createUniqueId, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { css, theme, type StyleObject } from "@/design-engine";
import { Checkbox } from "@/components/checkboxes/Checkbox";
import { tableHeights } from "./Table.styles";
import {
  defaultRowsPerPageOptions,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  tableHeight,
  TablePagination,
  TableRow,
  TableSortButton,
  type CellAlign,
  type PaginationState,
  type SortDirection,
  type TableContainerProps,
  type TableDensity,
} from "./Table";

// One column of a <DataTable>, in the spirit of TanStack Table's column definitions.
export type Column<T> = {
  // Unique among the columns. It names the column in the sort state.
  id: string;
  header: JSX.Element;
  cell: (row: T) => JSX.Element;
  align?: CellAlign;
  // Renders the column's cells as <th scope="row">, so screen readers use them to name each row.
  rowHeader?: boolean;
  // Makes the column sortable in the browser: the rows are ordered by this value. With `pagination.rowCount` the
  // server sorts instead, so the table only calls `onSortChange`, the same as `sortable`.
  sortValue?: (row: T) => string | number;
  // Makes the column sortable without a `sortValue`. The table only calls `onSortChange` and leaves
  // the order to the page, for example to sort on the server.
  sortable?: boolean;
  // A CSS width, such as "8rem". Without one the browser sizes the column to its content, which can change from
  // page to page. Columns without a width share the space that's left.
  // A `theme.sizes` value works too, such as `width: theme.sizes[24]` (6rem): the width is set as an inline style,
  // not through css(), so any runtime string is fine. theme.sizes stops at 6.25rem (`theme.sizes[25]`), so use a rem
  // string for wider columns.
  width?: string;
};

// The selected rows of a <DataTable>, by row id. The page owns it, so it can read the selection, for example
// for bulk actions, and keep it when the rows change.
export type RowSelection = {
  isSelected: (id: string) => boolean;
  // Selects or clears every id in `ids`.
  set: (ids: readonly string[], selected: boolean) => void;
  clear: () => void;
  // The selected ids, in the order they were selected.
  readonly ids: string[];
};

// A store keyed by id, so toggling one row re-runs only that row: each row reads only its own key.
export function createRowSelection(initialIds: readonly string[] = []): RowSelection {
  const [selected, setSelected] = createStore<Record<string, true>>(
    Object.fromEntries(initialIds.map((id) => [id, true] as const)),
    { name: "rowSelection" },
  );

  return {
    isSelected: (id) => selected[id] === true,
    set(ids, isSelected) {
      setSelected((draft) => {
        for (const id of ids) {
          if (isSelected) draft[id] = true;
          else delete draft[id];
        }
      });
    },
    clear() {
      setSelected((draft) => {
        for (const id of Object.keys(draft)) delete draft[id];
      });
    },
    get ids() {
      return Object.keys(selected);
    },
  };
}

// The column the rows are sorted by, or null when they are in their given order.
export type DataTableSort = { columnId: string; direction: SortDirection } | null;

// Splits the rows into pages, with a <TablePagination> footer under the table. The page owns the state.
// Make one with createPagination().
export type DataTablePagination = PaginationState & {
  // The number of rows on the server. Pass it when `rows` is already the current page, for example from a
  // paged API: the table then shows `rows` as given. Without it the table sorts every row and slices out the page.
  readonly rowCount?: number;
};

// The page and the rows per page for a <DataTable>, in signals, the same way createRowSelection() holds a selection.
// Pass it as is: `pagination={pagination}`. Spreading it would read the page once and lose the updates.
export function createPagination(
  options: { rowsPerPage?: number; rowsPerPageOptions?: readonly number[] } = {},
): PaginationState {
  const [page, setPage] = createSignal(0, { name: "pagination.page" });
  const [rowsPerPage, setRowsPerPage] = createSignal(
    options.rowsPerPage ?? (options.rowsPerPageOptions ?? defaultRowsPerPageOptions)[0],
    { name: "pagination.rowsPerPage" },
  );

  return {
    get page() {
      return page();
    },
    get rowsPerPage() {
      return rowsPerPage();
    },
    onPageChange: setPage,
    onRowsPerPageChange: setRowsPerPage,
    rowsPerPageOptions: options.rowsPerPageOptions,
  };
}

export type DataTableProps<T> = {
  // Names the table for screen readers.
  "aria-label": string;
  columns: readonly Column<T>[];
  rows: readonly T[];
  // A stable id for each row. Rows are kept by id, so new objects for the same records don't rebuild their rows.
  getRowId: (row: T) => string;
  // Shown in place of the rows when there are none. Defaults to "No rows".
  empty?: JSX.Element;
  height?: TableContainerProps["height"];
  stickyHeader?: boolean;
  density?: TableDensity;
  // The current sort. Pass it to control the sort from the page. Without it the table keeps its own.
  sort?: DataTableSort;
  // Called when a sortable header is clicked, with the next sort.
  onSortChange?: (sort: DataTableSort) => void;
  // Adds a checkbox column. Make one with createRowSelection(). With pagination, changing the page, the rows per
  // page or the sort clears it, so every selected row is always on screen.
  selection?: RowSelection;
  // Makes the rows clickable, for example to open a record. A click on a row's checkbox doesn't count.
  onRowClick?: (row: T) => void;
  pagination?: DataTablePagination;
};

const emptyCellStyles = { textAlign: "center", color: theme.colors.mutedTextColor } satisfies StyleObject;

const ariaSort = { asc: "ascending", desc: "descending" } as const;

// A click on a column's header moves its sort through asc → desc → none.
function nextSort(current: DataTableSort, columnId: string): DataTableSort {
  if (current?.columnId !== columnId) return { columnId, direction: "asc" };
  return current.direction === "asc" ? { columnId, direction: "desc" } : null;
}

function compare(a: string | number, b: string | number) {
  return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
}

// A table built from a list of column definitions. For layouts that don't fit columns, use the Table primitives.
export function DataTable<T>(props: DataTableProps<T>) {
  const [ownSort, setOwnSort] = createSignal<DataTableSort>(null, { name: "DataTable.sort" });
  const sort = () => (props.sort === undefined ? ownSort() : props.sort);

  // Moving to other rows clears the selection. A selection left on another page would be out of sight,
  // so a bulk action could reach rows the user can't see.
  const goToPage = (page: number) => {
    props.selection?.clear();
    props.pagination?.onPageChange(page);
  };

  // A new order or page size makes the current page meaningless, so both go back to the first page.
  const changeSort = (columnId: string) => {
    const next = nextSort(sort(), columnId);
    setOwnSort(next);
    props.onSortChange?.(next);
    if (props.pagination) goToPage(0);
  };
  const changeRowsPerPage = (rowsPerPage: number) => {
    props.pagination?.onRowsPerPageChange(rowsPerPage);
    goToPage(0);
  };

  // Only columns with a `sortValue` reorder the rows here. A copy, so the page's array keeps its order.
  // Array.prototype.sort is stable, so equal values keep their given order.
  // With a `rowCount` the rows are one page from the server, which sorts them, so they are shown as given.
  const sortedRows = createMemo(
    () => {
      const current = sort();
      const sortValue = current && props.columns.find((column) => column.id === current.columnId)?.sortValue;
      if (!current || !sortValue || props.pagination?.rowCount !== undefined) return props.rows;
      const sign = current.direction === "asc" ? 1 : -1;
      return [...props.rows].sort((a, b) => sign * compare(sortValue(a), sortValue(b)));
    },
    { name: "DataTable.sortedRows" },
  );

  const rowCount = () => props.pagination?.rowCount ?? props.rows.length;
  // A page past the end, for example after the rows shrink, shows the last page that exists. Only the display
  // is clamped: the page's own state is left as it is.
  const page = () => {
    const pagination = props.pagination;
    if (!pagination) return 0;
    const lastPage = Math.max(0, Math.ceil(rowCount() / pagination.rowsPerPage) - 1);
    return Math.min(Math.max(0, pagination.page), lastPage);
  };

  const pageRows = createMemo(
    () => {
      const pagination = props.pagination;
      if (!pagination || pagination.rowCount !== undefined) return sortedRows();
      const start = page() * pagination.rowsPerPage;
      return sortedRows().slice(start, start + pagination.rowsPerPage);
    },
    { name: "DataTable.pageRows" },
  );

  // The header checkbox acts on the rows on screen.
  const visibleIds = createMemo(() => pageRows().map(props.getRowId), { name: "DataTable.visibleIds" });
  const visibleIdSet = createMemo(() => new Set(visibleIds()), { name: "DataTable.visibleIdSet" });
  // Reads the selection's list of ids once, not each visible row's key. Reading every key would subscribe this memo
  // to one source per row (WIDE_SCOPE_DEPS).
  const selectedCount = createMemo(
    () => props.selection?.ids.filter((id) => visibleIdSet().has(id)).length ?? 0,
    { name: "DataTable.selectedCount" },
  );
  const allSelected = () => visibleIds().length > 0 && selectedCount() === visibleIds().length;
  const toggleAll = () => props.selection?.set(visibleIds(), !allSelected());

  const columnCount = () => props.columns.length + (props.selection ? 1 : 0);

  const height = () => tableHeight(props.height);

  return (
    <div class={css(layoutStyles, height().kind && tableHeights[height().kind!])} style={height().style}>
      <TableContainer stickyHeader={props.stickyHeader} cssOverrides={scrollBoxStyles}>
        <Table aria-label={props["aria-label"]} density={props.density}>
          <TableHead>
            <TableRow>
              <Show when={props.selection}>
                <TableHeaderCell scope="col" cssOverrides={checkboxCellStyles}>
                  <Checkbox
                    aria-label="Select all rows"
                    checked={allSelected()}
                    indeterminate={selectedCount() > 0 && !allSelected()}
                    onChange={toggleAll}
                  />
                </TableHeaderCell>
              </Show>
              <For each={props.columns}>
                {(column) => {
                  const direction = () => (sort()?.columnId === column.id ? sort()!.direction : false);
                  return (
                    <TableHeaderCell
                      scope="col"
                      align={column.align}
                      aria-sort={direction() ? ariaSort[direction() as SortDirection] : undefined}
                      // An inline style, because css() only takes values it can read at build time.
                      // The header cell's width sizes the whole column.
                      style={column.width ? { width: column.width } : undefined}
                    >
                      <Show when={column.sortValue || column.sortable} fallback={column.header}>
                        <TableSortButton direction={direction()} onClick={() => changeSort(column.id)}>
                          {column.header}
                        </TableSortButton>
                      </Show>
                    </TableHeaderCell>
                  );
                }}
              </For>
            </TableRow>
          </TableHead>
          <TableBody>
            <Show
              when={props.rows.length > 0}
              fallback={
                <TableRow>
                  <TableCell colspan={columnCount()} cssOverrides={emptyCellStyles}>
                    {props.empty ?? "No rows"}
                  </TableCell>
                </TableRow>
              }
            >
              <For each={pageRows()} keyed={props.getRowId}>
                {(row) => (
                  <DataTableRow
                    row={row()}
                    id={props.getRowId(row())}
                    columns={props.columns}
                    selection={props.selection}
                    onRowClick={props.onRowClick}
                  />
                )}
              </For>
            </Show>
          </TableBody>
        </Table>
      </TableContainer>
      <Show when={props.pagination}>
        {(pagination) => (
          <TablePagination
            page={page()}
            rowsPerPage={pagination().rowsPerPage}
            count={rowCount()}
            rowsPerPageOptions={pagination().rowsPerPageOptions}
            onPageChange={goToPage}
            onRowsPerPageChange={changeRowsPerPage}
          />
        )}
      </Show>
    </div>
  );
}

// The wrapper takes the height, and the scroll box fills what the pagination footer leaves.
// minHeight: 0 lets the scroll box shrink below its rows' height, so it scrolls instead of overflowing.
const layoutStyles = { display: "flex", flexDirection: "column" } satisfies StyleObject;
const scrollBoxStyles = { flex: "1", minHeight: "0" } satisfies StyleObject;

const checkboxCellStyles = { width: "1%", verticalAlign: "middle" } satisfies StyleObject;

// Clicks on these inside a row are the control's own, not a click on the row.
const interactiveSelector = "a, button, input, label, select, textarea";

type DataTableRowProps<T> = {
  row: T;
  id: string;
  columns: readonly Column<T>[];
  selection?: RowSelection;
  onRowClick?: (row: T) => void;
};

// Its own component, so the re-run attribution reports a row by name.
function DataTableRow<T>(props: DataTableRowProps<T>) {
  const isSelected = () => props.selection?.isSelected(props.id) ?? false;

  // The checkbox is named after the row's header cell, such as "Select #1001", so screen readers say which row it
  // selects. Its aria-labelledby lists itself first, which reads its own aria-label ("Select"), then the header cell.
  // Without a rowHeader column it falls back to the row id.
  const baseId = createUniqueId();
  const checkboxId = `${baseId}-select`;
  const headerId = `${baseId}-header`;
  const rowHeaderColumn = () => props.columns.find((column) => column.rowHeader);

  const onClick = (event: MouseEvent) => {
    if ((event.target as Element).closest(interactiveSelector)) return;
    props.onRowClick?.(props.row);
  };

  return (
    <TableRow
      hover={!!props.onRowClick}
      selected={isSelected()}
      onClick={props.onRowClick ? onClick : undefined}
      cssOverrides={props.onRowClick ? clickableRowStyles : undefined}
    >
      <Show when={props.selection}>
        {(selection) => (
          <TableCell cssOverrides={checkboxCellStyles}>
            <Checkbox
              id={checkboxId}
              aria-label={rowHeaderColumn() ? "Select" : `Select row ${props.id}`}
              aria-labelledby={rowHeaderColumn() ? `${checkboxId} ${headerId}` : undefined}
              checked={isSelected()}
              onChange={(event) => selection().set([props.id], event.currentTarget.checked)}
            />
          </TableCell>
        )}
      </Show>
      <For each={props.columns}>
        {(column) =>
          column.rowHeader ? (
            // Normal weight, so the row header reads like data.
            <TableHeaderCell
              id={column === rowHeaderColumn() ? headerId : undefined}
              scope="row"
              align={column.align}
              cssOverrides={{ fontWeight: "normal" }}
            >
              {column.cell(props.row)}
            </TableHeaderCell>
          ) : (
            <TableCell align={column.align}>{column.cell(props.row)}</TableCell>
          )
        }
      </For>
    </TableRow>
  );
}

const clickableRowStyles = { cursor: "pointer" } satisfies StyleObject;
