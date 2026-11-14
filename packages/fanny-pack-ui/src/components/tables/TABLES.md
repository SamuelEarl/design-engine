# Tables

There are two layers:

- **`DataTable`** (`DataTable.tsx`) builds a whole table from a list of column definitions. It does sorting, row selection, clickable rows, an empty state, and pagination. Use it for lists of records, such as orders and products.
- **The Table primitives** (`Table.tsx`) are thin wrappers over the native table elements, in the spirit of MUI's Table components. `DataTable` is built from them. Use them for tables that don't fit a list of columns, such as a table with merged cells or a totals row.

Neither uses a table library. TanStack Table's Solid adapter doesn't support Solid 2, and Kobalte has no table.

---

## Example usage

A page of orders, sorted in the browser, 25 rows to a page. The page owns the page number and the page size.

```tsx
import { theme } from "@/design-engine";
import { CardPage, createPagination, DataTable, type Column } from "@/components";
import { formatIntegerToCurrency } from "@/components/utils";
import { orders, type Order } from "@/data/orders";

const columns: Column<Order>[] = [
  { id: "number", header: "Order", cell: (order) => order.number, rowHeader: true, width: theme.sizes[25] },
  { id: "customer", header: "Customer", cell: (order) => order.customer, sortValue: (order) => order.customer },
  {
    id: "total",
    header: "Total",
    cell: (order) => formatIntegerToCurrency(order.total),
    align: "right",
    sortValue: (order) => order.total,
    width: "8rem",
  },
];

export default function Orders() {
  const pagination = createPagination();

  return (
    <CardPage title="Orders">
      <DataTable
        aria-label="Orders"
        columns={columns}
        rows={orders}
        getRowId={(order) => order.id}
        height="100%"
        empty="No orders yet"
        pagination={pagination}
      />
    </CardPage>
  );
}
```

`src/routes/orders/index.tsx` is the complete page.

<br />

## Columns

Each `Column<T>` has a unique `id`, a `header`, and a `cell` function that renders one row's content for the column.

| Field | Type | Description |
|-------|------|-------------|
| `id` | `string` | Unique among the columns. It names the column in the sort state. |
| `header` | `JSX.Element` | The column heading |
| `cell` | `(row: T) => JSX.Element` | The cell content for one row |
| `align` | `"left" \| "right" \| "center"` | Defaults to `"left"`. Use `"right"` for numbers, such as totals, so their digits line up. |
| `rowHeader` | `boolean` | Renders the column's cells as `<th scope="row">`, so screen readers use them to name each row. They keep the normal text weight. Give one column per table `rowHeader`, usually the first. |
| `sortValue` | `(row: T) => string \| number` | Makes the column sortable in the browser, by this value |
| `sortable` | `boolean` | Makes the column sortable without a `sortValue`. The table only calls `onSortChange`, and the page orders the rows, for example on the server. |
| `width` | `string` | A CSS width for the column. See [Column widths](#column-widths). |

### Column widths

Without a `width`, the browser sizes each column to its content. With pagination, the content changes from page to page, so the columns shift. Give the short, fixed columns, such as numbers, dates, statuses and totals, a `width`. Leave one flexible column, such as a name, without one: the columns without a width share the space that's left.

`width` takes any CSS width, such as `"8rem"`. You can pass a `theme.sizes` value too:

```tsx
import { theme } from "@/design-engine";

{ id: "number", header: "Order", cell: (order) => order.number, width: theme.sizes[24] } // 6rem
```

This works because the table sets the width as an inline `style` on the column's header cell, not through `css()`. `css()` only takes values it can read at build time (see "Dynamic values" in `packages/design-engine/README.md`), but an inline style takes any string.

`theme.sizes` is an 8px grid that stops at 6.25rem (`theme.sizes[25]`). For a wider column, pass a rem string such as `"8rem"` or `"9rem"`.

Leave room for the sort icon (16px) and the cell padding (`theme.sizes[4]` on each side) as well as the content.

<br />

## Rows and empty state

`rows` is the array of records, and `getRowId` returns a stable id for each one. The rows are kept by id, so when the page passes new objects for the same records, for example after a refetch, the table updates the existing rows instead of rebuilding them.

When `rows` is empty, the table shows one row with `empty`, which defaults to "No rows".

```tsx
<DataTable aria-label="Products" columns={columns} rows={[]} getRowId={(p) => p.id} empty="No products yet" />
```

<br />

## Sorting

A column with `sortValue` gets a sort button in its header. Each click moves its sort through ascending → descending → none, and the header cell sets `aria-sort`. Strings compare with `localeCompare`, numbers by value. The sort is stable, so rows with equal values keep their given order. The page's `rows` array isn't changed.

Without a `sort` prop, the table keeps its own sort state. To control it from the page, for example to keep it in the URL, pass `sort` and update it in `onSortChange`:

```tsx
const [sort, setSort] = createSignal<DataTableSort>(null, { name: "Orders.sort" });

<DataTable sort={sort()} onSortChange={setSort} /* … */ />
```

To sort on the server, use `sortable: true` instead of `sortValue`. The table then shows the sort button and calls `onSortChange`, but leaves the rows in the order given.

<br />

## Selection

Pass a selection from `createRowSelection()` to add a checkbox column. The page owns the selection, so it can read the selected ids, for example for bulk actions.

```tsx
import { createRowSelection } from "@/components";

const selection = createRowSelection();

<DataTable selection={selection} /* … */ />
<Button disabled={selection.ids.length === 0} onClick={() => archive(selection.ids)}>Archive</Button>
```

| Member | Description |
|--------|-------------|
| `isSelected(id)` | Whether the row with this id is selected |
| `set(ids, selected)` | Selects or clears every id in `ids` |
| `clear()` | Clears the selection |
| `ids` | The selected ids, in the order they were selected |

The header checkbox selects or clears the rows on screen. It shows a dash (indeterminate) when only some of them are selected. Selected rows are highlighted.

Each row's checkbox is named after the row's `rowHeader` cell, such as "Select #1001", so screen readers say which row it selects. Without a `rowHeader` column it falls back to the row id ("Select row 1001"), so give one column `rowHeader: true` when you add a selection.

With pagination, changing the page, the rows per page or the sort **clears the selection**. That way every selected row is always on screen, and a bulk action never reaches rows the user can't see. Without pagination, sorting keeps the selection, because every row stays on screen.

The selection is a store keyed by id, so toggling one row re-runs only that row and the header checkbox, however many rows there are. `DataTable.test.tsx` checks this with a re-run budget.

<br />

## Clickable rows

`onRowClick` makes each row clickable, for example to open the record, and highlights the row under the pointer. A click on a control inside the row, such as its checkbox, a link or a button, doesn't count as a row click.

```tsx
<DataTable onRowClick={(order) => navigate(`/orders/${order.id}`)} /* … */ />
```

A row click is a mouse shortcut. Keyboard users can't focus a row, so put a link in one of the cells as well.

<br />

## Pagination

`pagination` splits the rows into pages and adds a `TablePagination` footer under the table. The page owns the state. `createPagination()` makes it, the same way `createRowSelection()` makes a selection:

```tsx
import { createPagination } from "@/components";

const pagination = createPagination(); // page 0, 25 rows per page
const pagination = createPagination({ rowsPerPage: 50, rowsPerPageOptions: [50, 100] });

<DataTable pagination={pagination} /* … */ />
```

Its `page` and `rowsPerPage` are getters over named signals (`pagination.page` and `pagination.rowsPerPage`), so pass the object as is. Spreading it, as in `{ ...pagination, rowCount }`, reads the page once and the table stops following it. To add `rowCount`, use Solid's `merge()`: `merge(pagination, { get rowCount() { return total(); } })`.

You can also build the object by hand from your own signals. It has these fields:

| Field | Type | Description |
|-------|------|-------------|
| `page` | `number` | The current page, counting from 0 |
| `rowsPerPage` | `number` | Rows on each page |
| `onPageChange` | `(page: number) => void` | Called with the new page |
| `onRowsPerPageChange` | `(rowsPerPage: number) => void` | Called with the new page size |
| `rowsPerPageOptions` | `readonly number[]` | The choices in the "Rows per page" select. Defaults to `[25, 50, 100]`. If `rowsPerPage` isn't one of them, it is added, so the select always shows the real value. |
| `rowCount` | `number` | The total number of rows on the server. See below. |

There are two modes:

- **In the browser (no `rowCount`):** `rows` holds every row. The table sorts them all, then shows the current page.
- **On the server (`rowCount` given):** `rows` is already the current page, for example from a paged tRPC endpoint. The table shows it as given and uses `rowCount` for the total. The server does the sorting too: every sortable column, with `sortValue` or `sortable`, only calls `onSortChange`.

Changing the sort or the rows per page goes back to the first page. If the page is past the end, for example after rows were removed, the table shows the last page. Only the display moves: the page's own `page` state is left as it is.

<br />

## Height and layout

`height` sets the table's height. The rows scroll inside it, and the pagination footer stays below the scroll box.

| Value | Effect |
|-------|--------|
| None | The table grows with its rows |
| `"fill-page"` | Fills the page below a card heading. Uses the same `fillPageHeight` heights as the body of `CardPage`, for mobile and `@xl`. |
| Any CSS height, such as `"400px"` or `"100%"` | That height. It goes through a CSS variable, because `css()` only takes values it can read at build time. |

`stickyHeader` keeps the column headers in view while the rows scroll. It defaults to `true`. Tables wider than their container scroll horizontally.

### In a page card

`CardPage` is the page card. Its body fills the page below its heading, so give the table `height="100%"`:

```tsx
<CardPage title="Orders">
  <DataTable height="100%" /* … */ />
</CardPage>
```

The rows then scroll inside the card under a pinned header, the pagination footer stays in view, and the page itself doesn't scroll. Don't use `"fill-page"` here. The card's top border adds 1px, so the page would scroll by 1px.

#### Loading and errors

The card body holds the page's `<Errored>` and `<Loading>` boundaries, so the heading stays while the children load or fail. A page doesn't add its own.

| Prop | Default | Shows |
|------|---------|-------|
| `loadingFallback` | `<p>Loading…</p>` | While the children wait for their first data. Later refreshes keep the content on screen. |
| `errorFallback` | "Something went wrong." with a Retry button | `(error, retry) => JSX.Element`, when the children throw, for example when a fetch fails. `error` is an accessor and `retry` loads the children again. It renders in a `role="alert"` container. |

#### A toolbar above the table

`cards/CardPage.styles.ts` has the styles for a toolbar row between the heading and the table, as on /products and /services:

```tsx
import {
  tableAreaStyles, toolbarLayoutStyles, toolbarStyles, toolbarTextStyles,
} from "@/components/cards/CardPage.styles";

<CardPage title="Services" loadingFallback={<p>Checking services…</p>}>
  <div class={css(toolbarLayoutStyles)}>
    <div class={css(toolbarStyles)}>
      <p class={css(toolbarTextStyles)}>checked {secondsAgo()}s ago</p>
      <Button size="xs" onClick={refresh}>Refresh</Button>
    </div>
    <div class={css(tableAreaStyles)}>
      <DataTable height="100%" /* … */ />
    </div>
  </div>
</CardPage>
```

`toolbarLayoutStyles` fills the card body. `tableAreaStyles` gives the table the height left under the toolbar.

<br />

## Density

`density="compact"` uses less vertical padding in every cell (`theme.sizes[1]` instead of `theme.sizes[2]`), for dense lists.

<br />

## Table primitives

Use these for tables that `DataTable` doesn't fit. They render the native elements, so screen readers get real table semantics.

```tsx
import {
  Table, TableBody, TableCell, TableContainer, TableFooter, TableHead, TableHeaderCell, TableRow,
} from "@/components";

<TableContainer height="400px">
  <Table aria-label="Invoice">
    <TableHead>
      <TableRow>
        <TableHeaderCell scope="col">Item</TableHeaderCell>
        <TableHeaderCell scope="col" align="right">Amount</TableHeaderCell>
      </TableRow>
    </TableHead>
    <TableBody>
      <TableRow>
        <TableHeaderCell scope="row">Hosting</TableHeaderCell>
        <TableCell align="right">$20.00</TableCell>
      </TableRow>
    </TableBody>
    <TableFooter>
      <TableRow>
        <TableHeaderCell scope="row">Total</TableHeaderCell>
        <TableCell align="right">$20.00</TableCell>
      </TableRow>
    </TableFooter>
  </Table>
</TableContainer>
```

| Component | Element | Props beyond the native ones |
|-----------|---------|------------------------------|
| `TableContainer` | `<div>` | `height` (`"fill-page"` or a CSS height), `stickyHeader` (defaults to `true`). The scroll box: it scrolls within its height, and horizontally when the table is wider. |
| `Table` | `<table>` | `density` (`"default"` or `"compact"`), shared with every cell |
| `TableHead`, `TableBody`, `TableFooter` | `<thead>`, `<tbody>`, `<tfoot>` | None. Inside a `TableContainer` with `stickyHeader`, the whole `TableHead` sticks, so a shadow on it stays in view. `TableBody` and `TableFooter` scroll. Use `TableFooter` for summary rows, such as totals. |
| `TableRow` | `<tr>` | `hover` highlights the row under the pointer, `selected` highlights it |
| `TableHeaderCell` | `<th>` | `scope` (required: `"col"` in the head, `"row"` for a cell that names its row), `align` |
| `TableCell` | `<td>` | `align` |
| `TableSortButton` | `<button>` | `direction` (`"asc"`, `"desc"` or `false`). Put it inside a header cell and set `aria-sort` on the cell. |
| `TablePagination` | `<div>` | `page`, `rowsPerPage`, `count`, `onPageChange`, `onRowsPerPageChange`, `rowsPerPageOptions`. Put it outside the `TableContainer`, so it never scrolls away. |

`TablePagination` shows a "Rows per page" select, the range ("26–50 of 240") in an `aria-live` paragraph so screen readers announce page changes, and previous and next buttons that are disabled on the first and last page.

<br />

## Style overrides

The components don't accept `class`. Pass a style object to `cssOverrides` instead. `css()` adds it last, so its values win over the built-in styles. `DataTable` itself has no `cssOverrides`. For a different look, build the table from the primitives.

```tsx
<TableCell cssOverrides={{ fontWeight: "600" }}>$20.00</TableCell>
```

`src/design-engine/styles/base.ts` has no `table`, `tr`, `th` or `td` rules, so a plain `<table>` gets only the browser's defaults and the reset in `preflight.css`. Build tables from these components, as `/orders` and `/services` do.

<br />

## Implementation

- **Sticky header borders.** The table uses `border-collapse: separate` with no spacing. It looks the same as `collapse`, but the cell borders belong to the cells, so the stuck header keeps its cells' bottom borders. With `collapse` the borders belong to the table and scroll away. The `<thead>` sticks, not its cells, so a shadow on it stays with the header. The stuck `<thead>` gets the surface background and `z-index: 1`, so the rows scroll under it.
- **Context.** `TableContainer` tells the `TableHead` whether it sticks, and `Table` tells the cells the density. The context values are read through getters, so the head and cells follow prop changes.
- **Runtime values.** `css()` only takes values it can read at build time. `align` and `density` go through lookup objects of fixed styles. A custom height goes through the `--table-height` CSS variable set in `style`. `TableContainer` and `DataTable` share this: `tableHeight()` in `Table.tsx` picks a style from the `tableHeights` lookup in `Table.styles.ts`, and returns the `style` for a custom height. A column `width` is an inline style.
- **Layout with pagination.** `DataTable` puts the height on an outer flex column. The `TableContainer` inside it gets `flex: 1; min-height: 0`, so it takes the space the pagination footer leaves and scrolls instead of overflowing.
- **Re-runs.** `DataTableRow` is its own component, and each row reads only its own selection key. The header checkbox counts the selected rows on screen from `selection.ids` and a set of the visible ids, so it reads one source, not one per row.
