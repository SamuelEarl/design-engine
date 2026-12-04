import { cleanup, fireEvent, render, within } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, describe, expect, test } from "vitest";
import { captureArtifact } from "@solidjs/diagnostics";
import "@solidjs/diagnostics/vitest";

import { css, theme } from "@/design-engine";
import { createPagination, createRowSelection, DataTable, type Column, type DataTableSort } from "./DataTable";

afterEach(cleanup);

type Order = { id: string; customer: string; total: number };

const orders: Order[] = [
  { id: "1001", customer: "Grace", total: 20 },
  { id: "1002", customer: "Ada", total: 5 },
  { id: "1003", customer: "Linus", total: 120 },
];

const columns: Column<Order>[] = [
  { id: "id", header: "Order", cell: (order) => `#${order.id}`, rowHeader: true },
  { id: "customer", header: "Customer", cell: (order) => order.customer },
  { id: "total", header: "Total", cell: (order) => `$${order.total}.00`, align: "right" },
];

// The text of each body row, in order.
function bodyRows(table: HTMLElement) {
  return [...table.querySelectorAll("tbody tr")].map((row) =>
    [...row.querySelectorAll("th, td")].map((cell) => cell.textContent),
  );
}

describe("<DataTable />", () => {
  test("renders a header cell per column and a row per item", () => {
    const { getByRole, getAllByRole } = render(() => (
      <DataTable aria-label="Orders" columns={columns} rows={orders} getRowId={(order) => order.id} />
    ));

    expect(getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["Order", "Customer", "Total"]);
    expect(bodyRows(getByRole("table", { name: "Orders" }))).toEqual([
      ["#1001", "Grace", "$20.00"],
      ["#1002", "Ada", "$5.00"],
      ["#1003", "Linus", "$120.00"],
    ]);
  });

  test("a rowHeader column renders normal-weight <th scope=row>, and align reaches the cells", () => {
    const { getAllByRole, getByText } = render(() => (
      <DataTable aria-label="Orders" columns={columns} rows={orders} getRowId={(order) => order.id} />
    ));

    expect(getAllByRole("rowheader").map((th) => th.getAttribute("scope"))).toEqual(["row", "row", "row"]);
    expect(getAllByRole("rowheader")[0].className.split(" ")).toContain(css({ fontWeight: "normal" }));
    expect(getByText("$20.00").className.split(" ")).toContain(css({ textAlign: "right" }));
    expect(getByText("Total").className.split(" ")).toContain(css({ textAlign: "right" }));
  });

  test("a column's width goes on its header cell, which sizes the whole column", () => {
    const sizedColumns: Column<Order>[] = [
      { id: "id", header: "Order", cell: (order) => `#${order.id}`, width: "8rem" },
      { id: "customer", header: "Customer", cell: (order) => order.customer },
    ];
    const { getByRole } = render(() => (
      <DataTable aria-label="Orders" columns={sizedColumns} rows={orders} getRowId={(order) => order.id} />
    ));

    expect(getByRole("columnheader", { name: "Order" }).style.width).toBe("8rem");
    expect(getByRole("columnheader", { name: "Customer" }).style.width).toBe("");
  });

  test("shows the empty content when there are no rows", () => {
    const { getByRole } = render(() => (
      <DataTable aria-label="Orders" columns={columns} rows={[]} getRowId={(order) => order.id} empty="No orders yet" />
    ));

    const cell = getByRole("cell", { name: "No orders yet" });
    expect(cell.getAttribute("colspan")).toBe("3");
  });

  test('height="fill-page" sizes the table and its pagination footer together, and the rows scroll inside', () => {
    const { getByRole } = render(() => (
      <DataTable
        aria-label="Orders"
        columns={columns}
        rows={orders}
        getRowId={(order) => order.id}
        height="fill-page"
        pagination={{ page: 0, rowsPerPage: 25, onPageChange: () => {}, onRowsPerPageChange: () => {} }}
      />
    ));
    const scrollBox = getByRole("table").parentElement!;
    const wrapper = scrollBox.parentElement!;

    expect(wrapper.className.split(" ")).toEqual(
      expect.arrayContaining(
        css({ height: "calc(100vh - 8px - 46px - 56px)", "@xl": { height: "calc(100vh - 16px - 56px)" } }).split(" "),
      ),
    );
    expect(scrollBox.className.split(" ")).toEqual(expect.arrayContaining(css({ overflow: "auto", minHeight: "0" }).split(" ")));
    expect(wrapper.contains(getByRole("button", { name: "Next page" }))).toBe(true);
    expect(scrollBox.contains(getByRole("button", { name: "Next page" }))).toBe(false);
  });

  describe("sorting", () => {
    const sortableColumns: Column<Order>[] = [
      { id: "id", header: "Order", cell: (order) => `#${order.id}`, rowHeader: true },
      { id: "customer", header: "Customer", cell: (order) => order.customer, sortValue: (order) => order.customer },
      { id: "total", header: "Total", cell: (order) => `$${order.total}.00`, sortValue: (order) => order.total },
    ];
    const customers = (table: HTMLElement) => bodyRows(table).map((row) => row[1]);
    const totals = (table: HTMLElement) => bodyRows(table).map((row) => row[2]);

    test("clicking a sortable header cycles ascending, descending, then unsorted", () => {
      const sorts: unknown[] = [];
      const { getByRole } = render(() => (
        <DataTable
          aria-label="Orders"
          columns={sortableColumns}
          rows={orders}
          getRowId={(order) => order.id}
          onSortChange={(sort) => sorts.push(sort)}
        />
      ));
      const table = getByRole("table");
      const header = getByRole("columnheader", { name: /Customer/ });
      const button = within(header).getByRole("button");

      fireEvent.click(button);
      flush();
      expect(customers(table)).toEqual(["Ada", "Grace", "Linus"]);
      expect(header.getAttribute("aria-sort")).toBe("ascending");

      fireEvent.click(button);
      flush();
      expect(customers(table)).toEqual(["Linus", "Grace", "Ada"]);
      expect(header.getAttribute("aria-sort")).toBe("descending");

      fireEvent.click(button);
      flush();
      expect(customers(table)).toEqual(["Grace", "Ada", "Linus"]);
      expect(header.hasAttribute("aria-sort")).toBe(false);

      expect(sorts).toEqual([
        { columnId: "customer", direction: "asc" },
        { columnId: "customer", direction: "desc" },
        null,
      ]);
    });

    test("numbers sort as numbers", () => {
      const { getByRole } = render(() => (
        <DataTable aria-label="Orders" columns={sortableColumns} rows={orders} getRowId={(order) => order.id} />
      ));

      fireEvent.click(within(getByRole("columnheader", { name: /Total/ })).getByRole("button"));
      flush();

      expect(totals(getByRole("table"))).toEqual(["$5.00", "$20.00", "$120.00"]);
    });

    test("only sortable columns get a sort button", () => {
      const { getByRole } = render(() => (
        <DataTable aria-label="Orders" columns={sortableColumns} rows={orders} getRowId={(order) => order.id} />
      ));

      expect(within(getByRole("columnheader", { name: "Order" })).queryByRole("button")).toBeNull();
    });

    test("a sortable column without sortValue leaves the order to the page", () => {
      const manualColumns: Column<Order>[] = [
        { id: "customer", header: "Customer", cell: (order) => order.customer, sortable: true },
      ];
      const sorts: unknown[] = [];
      const [sort, setSort] = createSignal<DataTableSort>(null, { name: "test.sort" });
      const { getByRole } = render(() => (
        <DataTable
          aria-label="Orders"
          columns={manualColumns}
          rows={orders}
          getRowId={(order) => order.id}
          sort={sort()}
          onSortChange={(next) => {
            sorts.push(next);
            setSort(next);
          }}
        />
      ));
      const header = getByRole("columnheader", { name: /Customer/ });

      fireEvent.click(within(header).getByRole("button"));
      flush();

      expect(sorts).toEqual([{ columnId: "customer", direction: "asc" }]);
      expect(header.getAttribute("aria-sort")).toBe("ascending");
      expect(bodyRows(getByRole("table")).map((row) => row[0])).toEqual(["Grace", "Ada", "Linus"]);
    });

    test("with a rowCount, a column with sortValue leaves the order to the server too", () => {
      const sorts: unknown[] = [];
      const { getByRole } = render(() => (
        <DataTable
          aria-label="Orders"
          columns={sortableColumns}
          rows={orders}
          getRowId={(order) => order.id}
          onSortChange={(next) => sorts.push(next)}
          pagination={{ page: 0, rowsPerPage: 25, rowCount: 60, onPageChange: () => {}, onRowsPerPageChange: () => {} }}
        />
      ));
      const header = getByRole("columnheader", { name: /Customer/ });

      fireEvent.click(within(header).getByRole("button"));
      flush();

      expect(sorts).toEqual([{ columnId: "customer", direction: "asc" }]);
      expect(header.getAttribute("aria-sort")).toBe("ascending");
      expect(customers(getByRole("table"))).toEqual(["Grace", "Ada", "Linus"]);
    });
  });

  describe("selection", () => {
    function renderSelectable(props: { onRowClick?: (order: Order) => void } = {}) {
      const selection = createRowSelection();
      const result = render(() => (
        <DataTable
          aria-label="Orders"
          columns={columns}
          rows={orders}
          getRowId={(order) => order.id}
          selection={selection}
          onRowClick={props.onRowClick}
        />
      ));
      const checkbox = (name: string) => result.getByRole("checkbox", { name }) as HTMLInputElement;
      return { ...result, selection, checkbox };
    }

    test("a row checkbox toggles that row's selection by id", () => {
      const { selection, checkbox } = renderSelectable();

      fireEvent.click(checkbox("Select #1002"));
      flush();

      expect(selection.ids).toEqual(["1002"]);
      expect(checkbox("Select #1002").checked).toBe(true);
      expect(checkbox("Select #1001").checked).toBe(false);

      fireEvent.click(checkbox("Select #1002"));
      flush();

      expect(selection.ids).toEqual([]);
    });

    test("the header checkbox selects every row, then clears them", () => {
      const { selection, checkbox } = renderSelectable();

      fireEvent.click(checkbox("Select all rows"));
      flush();
      expect([...selection.ids].sort()).toEqual(["1001", "1002", "1003"]);
      expect(checkbox("Select all rows").checked).toBe(true);

      fireEvent.click(checkbox("Select all rows"));
      flush();
      expect(selection.ids).toEqual([]);
      expect(checkbox("Select all rows").checked).toBe(false);
    });

    test("the header checkbox shows indeterminate while only some rows are selected", () => {
      const { checkbox } = renderSelectable();

      fireEvent.click(checkbox("Select #1001"));
      flush();

      expect(checkbox("Select all rows").indeterminate).toBe(true);
      expect(checkbox("Select all rows").checked).toBe(false);
    });

    test("selected rows are highlighted", () => {
      const { getByRole, checkbox } = renderSelectable();
      const highlighted = css({ backgroundColor: theme.colors.canvasBackgroundColor });

      fireEvent.click(checkbox("Select #1003"));
      flush();

      const rowOf = (name: string) => getByRole("rowheader", { name }).closest("tr")!;
      expect(rowOf("#1003").className.split(" ")).toContain(highlighted);
      expect(rowOf("#1001").className.split(" ")).not.toContain(highlighted);
    });

    test("a row checkbox is named after its row header, or after the row id without one", () => {
      const { checkbox } = renderSelectable();
      expect(checkbox("Select #1001")).toBeInTheDocument();
      cleanup();

      const { getByRole } = render(() => (
        <DataTable
          aria-label="Orders"
          columns={columns.map((column) => ({ ...column, rowHeader: false }))}
          rows={orders}
          getRowId={(order) => order.id}
          selection={createRowSelection()}
        />
      ));
      expect(getByRole("checkbox", { name: "Select row 1001" })).toBeInTheDocument();
    });

    // A store keyed by id, so each row reads only its own key. With 50 rows a regression to one shared read
    // would re-run every row.
    test("toggling one row re-runs only that row and the header checkbox", async () => {
      const manyOrders: Order[] = Array.from({ length: 50 }, (_, i) => ({
        id: String(2001 + i),
        customer: `Customer ${i}`,
        total: i,
      }));
      const selection = createRowSelection();
      const screen = render(() => (
        <DataTable
          aria-label="Orders"
          columns={columns}
          rows={manyOrders}
          getRowId={(order) => order.id}
          selection={selection}
        />
      ));

      const { artifact } = await captureArtifact(
        () => {
          fireEvent.click(screen.getByRole("checkbox", { name: "Select #2025" }));
        },
        { scenario: "data-table-toggle-row" },
      );

      expect(artifact).toHaveNoDiagnostics();
      expect(artifact).toHaveNoWaste();
      // The row's <tr> (its highlight) re-runs once, and no other row does.
      expect(artifact).toStayWithinRerunBudget(1, { scope: /^tr\./ });
      // That row's checkbox, the header checkbox, and the memo that counts the selected rows on screen.
      expect(artifact).toStayWithinRerunBudget(4);
    });

    test("onRowClick reports the clicked row, but a click on its checkbox doesn't", () => {
      const clicked: string[] = [];
      const { getByText, checkbox } = renderSelectable({ onRowClick: (order) => clicked.push(order.id) });

      fireEvent.click(getByText("Ada"));
      fireEvent.click(checkbox("Select #1001"));

      expect(clicked).toEqual(["1002"]);
    });
  });

  describe("pagination", () => {
    const sortableColumns: Column<Order>[] = [
      { id: "id", header: "Order", cell: (order) => `#${order.id}`, rowHeader: true },
      { id: "customer", header: "Customer", cell: (order) => order.customer, sortValue: (order) => order.customer },
    ];
    const orderIds = (table: HTMLElement) => bodyRows(table).map((row) => row.find((text) => text?.startsWith("#")));

    function renderPaged(
      options: { page?: number; rowsPerPage?: number; rows?: Order[]; rowCount?: number; selectable?: boolean } = {},
    ) {
      const [page, setPage] = createSignal(options.page ?? 0, { name: "test.page" });
      const [rowsPerPage, setRowsPerPage] = createSignal(options.rowsPerPage ?? 2, { name: "test.rowsPerPage" });
      const pageChanges: number[] = [];
      const selection = createRowSelection();
      const result = render(() => (
        <DataTable
          aria-label="Orders"
          columns={sortableColumns}
          rows={options.rows ?? orders}
          getRowId={(order) => order.id}
          selection={options.selectable ? selection : undefined}
          pagination={{
            page: page(),
            rowsPerPage: rowsPerPage(),
            rowsPerPageOptions: [2, 3],
            rowCount: options.rowCount,
            onPageChange: (next) => {
              pageChanges.push(next);
              setPage(next);
            },
            onRowsPerPageChange: setRowsPerPage,
          }}
        />
      ));
      return { ...result, table: result.getByRole("table"), pageChanges, selection };
    }

    test("in the browser it shows only the current page, and the range of the total", () => {
      const { table, getByText, getByRole } = renderPaged();

      expect(orderIds(table)).toEqual(["#1001", "#1002"]);
      expect(getByText("1–2 of 3")).toBeTruthy();

      fireEvent.click(getByRole("button", { name: "Next page" }));
      flush();

      expect(orderIds(table)).toEqual(["#1003"]);
      expect(getByText("3–3 of 3")).toBeTruthy();
    });

    test("the page is a slice of the sorted rows, not of the given order", () => {
      const { table, getByRole } = renderPaged();

      fireEvent.click(within(getByRole("columnheader", { name: /Customer/ })).getByRole("button"));
      flush();

      // Ada (1002), Grace (1001), then Linus (1003) on the next page.
      expect(orderIds(table)).toEqual(["#1002", "#1001"]);
    });

    test("with rowCount the rows are the current page from the server, shown as given", () => {
      const { table, getByText } = renderPaged({ page: 1, rows: orders, rowCount: 240, rowsPerPage: 3 });

      expect(orderIds(table)).toEqual(["#1001", "#1002", "#1003"]);
      expect(getByText("4–6 of 240")).toBeTruthy();
    });

    test("changing the sort or the rows per page goes back to the first page", () => {
      const { getByRole, getByLabelText, pageChanges } = renderPaged({ page: 1 });

      fireEvent.click(within(getByRole("columnheader", { name: /Customer/ })).getByRole("button"));
      flush();
      expect(pageChanges).toEqual([0]);

      fireEvent.click(getByRole("button", { name: "Next page" }));
      flush();
      fireEvent.change(getByLabelText("Rows per page"), { target: { value: "3" } });
      flush();
      expect(pageChanges).toEqual([0, 1, 0]);
    });

    test("createPagination() holds the page and the rows per page for the table", () => {
      const pagination = createPagination({ rowsPerPage: 2, rowsPerPageOptions: [2, 3] });
      const { getByRole, getByLabelText, getByText } = render(() => (
        <DataTable
          aria-label="Orders"
          columns={sortableColumns}
          rows={orders}
          getRowId={(order) => order.id}
          pagination={pagination}
        />
      ));
      expect(getByText("1–2 of 3")).toBeTruthy();

      fireEvent.click(getByRole("button", { name: "Next page" }));
      flush();
      expect(pagination.page).toBe(1);
      expect(getByText("3–3 of 3")).toBeTruthy();

      fireEvent.change(getByLabelText("Rows per page"), { target: { value: "3" } });
      flush();
      expect(pagination.rowsPerPage).toBe(3);
      expect(pagination.page).toBe(0);
      expect(getByText("1–3 of 3")).toBeTruthy();
    });

    test("createPagination() starts at the first page with 25 rows per page", () => {
      const pagination = createPagination();

      expect(pagination.page).toBe(0);
      expect(pagination.rowsPerPage).toBe(25);
    });

    test("a page past the end shows the last page that exists", () => {
      const { table, getByText } = renderPaged({ page: 5 });

      expect(orderIds(table)).toEqual(["#1003"]);
      expect(getByText("3–3 of 3")).toBeTruthy();
    });

    test("the header checkbox selects only the rows on the current page", () => {
      const { getByRole, selection } = renderPaged({ selectable: true });

      fireEvent.click(getByRole("checkbox", { name: "Select all rows" }));
      flush();

      expect([...selection.ids].sort()).toEqual(["1001", "1002"]);
    });

    // A selection on another page would be invisible, so a bulk action could reach rows the user can't see.
    test("changing the page, the rows per page or the sort clears the selection", () => {
      const { getByRole, getByLabelText, selection } = renderPaged({ selectable: true });
      const selectRow = (id: string) => {
        fireEvent.click(getByRole("checkbox", { name: `Select #${id}` }));
        flush();
        expect(selection.ids).toEqual([id]);
      };

      selectRow("1001");
      fireEvent.click(getByRole("button", { name: "Next page" }));
      flush();
      expect(selection.ids).toEqual([]);

      selectRow("1003");
      fireEvent.change(getByLabelText("Rows per page"), { target: { value: "3" } });
      flush();
      expect(selection.ids).toEqual([]);

      selectRow("1002");
      fireEvent.click(within(getByRole("columnheader", { name: /Customer/ })).getByRole("button"));
      flush();
      expect(selection.ids).toEqual([]);
    });
  });
});
