import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, test } from "vitest";

import { css, theme } from "@/design-engine";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableHeaderCell,
  TablePagination,
  TableRow,
  TableSortButton,
  type TableContainerProps,
} from "./Table";

afterEach(cleanup);

describe("Table primitives", () => {
  test("render a native table with column and row headers", () => {
    const { getByRole, getAllByRole } = render(() => (
      <Table aria-label="Orders">
        <TableHead>
          <TableRow>
            <TableHeaderCell scope="col">Order</TableHeaderCell>
            <TableHeaderCell scope="col">Total</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow>
            <TableHeaderCell scope="row">#1001</TableHeaderCell>
            <TableCell>$20.00</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    ));

    const table = getByRole("table", { name: "Orders" });
    expect(table.tagName).toBe("TABLE");
    expect(getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["Order", "Total"]);
    expect(getByRole("rowheader").textContent).toBe("#1001");
    expect(getByRole("cell").tagName).toBe("TD");
    expect(table.querySelector("thead tr th")).not.toBeNull();
    expect(table.querySelector("tbody tr td")).not.toBeNull();
  });

  describe("cells", () => {
    const classesOf = (element: Element) => element.className.split(" ");

    function renderCells(tableProps: { density?: "default" | "compact" } = {}) {
      return render(() => (
        <Table aria-label="Orders" {...tableProps}>
          <TableBody>
            <TableRow>
              <TableHeaderCell scope="row" align="center" cssOverrides={{ fontWeight: "normal" }}>
                #1001
              </TableHeaderCell>
              <TableCell align="right">$20.00</TableCell>
              <TableCell>Ada</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      ));
    }

    test("align sets the text alignment, and cells default to the left", () => {
      const { getByRole, getByText } = renderCells();

      expect(classesOf(getByRole("rowheader"))).toContain(css({ textAlign: "center" }));
      expect(classesOf(getByText("$20.00"))).toContain(css({ textAlign: "right" }));
      expect(classesOf(getByText("Ada"))).toContain(css({ textAlign: "left" }));
    });

    test('density="compact" uses less vertical padding than the default', () => {
      const compact = css({ paddingBlock: theme.sizes[1] });
      const roomy = css({ paddingBlock: theme.sizes[2] });

      const first = renderCells();
      expect(classesOf(first.getByText("Ada"))).toContain(roomy);
      cleanup();

      const second = renderCells({ density: "compact" });
      expect(classesOf(second.getByText("Ada"))).toContain(compact);
      expect(classesOf(second.getByText("Ada"))).not.toContain(roomy);
      expect(classesOf(second.getByRole("rowheader"))).toContain(compact);
    });

    test("cssOverrides go on the cell", () => {
      const { getByRole } = renderCells();

      expect(classesOf(getByRole("rowheader"))).toContain(css({ fontWeight: "normal" }));
    });
  });

  describe("<TableRow />", () => {
    const classesOf = (element: Element) => element.className.split(" ");
    const highlighted = css({ backgroundColor: theme.colors.canvasBackgroundColor });
    const highlightedOnHover = css({ ":hover": { backgroundColor: theme.colors.canvasBackgroundColor } });

    test("selected rows are highlighted, and hover rows highlight under the pointer", () => {
      const { getByText } = render(() => (
        <Table aria-label="Orders">
          <TableBody>
            <TableRow data-testid="plain">
              <TableCell>plain</TableCell>
            </TableRow>
            <TableRow hover>
              <TableCell>hover</TableCell>
            </TableRow>
            <TableRow selected>
              <TableCell>selected</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      ));

      const row = (text: string) => getByText(text).closest("tr")!;
      expect(classesOf(row("plain"))).not.toContain(highlighted);
      expect(classesOf(row("plain"))).not.toContain(highlightedOnHover);
      expect(classesOf(row("hover"))).toContain(highlightedOnHover);
      expect(classesOf(row("selected"))).toContain(highlighted);
    });
  });

  test("<TableFooter /> renders a <tfoot> that doesn't stick", () => {
    const stuck = css({ position: "sticky", top: "0" }).split(" ");
    const { getByRole } = render(() => (
      <TableContainer>
        <Table aria-label="Orders">
          <TableFooter>
            <TableRow>
              <TableHeaderCell scope="row">Total</TableHeaderCell>
              <TableCell align="right">$20.00</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </TableContainer>
    ));

    const footer = getByRole("rowheader").closest("tfoot")!;
    expect(footer).not.toBeNull();
    expect(footer.className.split(" ")).not.toEqual(expect.arrayContaining(stuck));
  });

  describe("<TableSortButton />", () => {
    test("names the sort direction for screen readers and calls onClick", () => {
      const clicks: string[] = [];
      const { getByRole } = render(() => (
        <Table aria-label="Orders">
          <TableHead>
            <TableRow>
              <TableHeaderCell scope="col" aria-sort="ascending">
                <TableSortButton direction="asc" onClick={() => clicks.push("total")}>
                  Total
                </TableSortButton>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
        </Table>
      ));

      const button = getByRole("button", { name: /Total/ });
      fireEvent.click(button);

      expect(clicks).toEqual(["total"]);
      expect(button.getAttribute("type")).toBe("button");
      expect(getByRole("columnheader").getAttribute("aria-sort")).toBe("ascending");
    });
  });

  describe("<TablePagination />", () => {
    function renderPagination(props: { page: number; count: number; rowsPerPage?: number }) {
      const calls: { page: number[]; rowsPerPage: number[] } = { page: [], rowsPerPage: [] };
      const result = render(() => (
        <TablePagination
          page={props.page}
          count={props.count}
          rowsPerPage={props.rowsPerPage ?? 25}
          onPageChange={(page) => calls.page.push(page)}
          onRowsPerPageChange={(rowsPerPage) => calls.rowsPerPage.push(rowsPerPage)}
        />
      ));
      return { ...result, calls };
    }

    test("shows which rows are on screen out of the total", () => {
      const { getByText } = renderPagination({ page: 1, count: 240 });

      expect(getByText("26–50 of 240").getAttribute("aria-live")).toBe("polite");
    });

    test("the last page shows only the rows that exist", () => {
      const { getByText } = renderPagination({ page: 9, count: 240 });

      expect(getByText("226–240 of 240")).toBeTruthy();
    });

    test("previous and next ask for the neighboring pages", () => {
      const { getByRole, calls } = renderPagination({ page: 1, count: 240 });

      fireEvent.click(getByRole("button", { name: "Previous page" }));
      fireEvent.click(getByRole("button", { name: "Next page" }));

      expect(calls.page).toEqual([0, 2]);
    });

    test("previous is disabled on the first page, and next on the last page", () => {
      const first = renderPagination({ page: 0, count: 240 });
      expect(first.getByRole("button", { name: "Previous page" }).hasAttribute("disabled")).toBe(true);
      expect(first.getByRole("button", { name: "Next page" }).hasAttribute("disabled")).toBe(false);
      cleanup();

      const last = renderPagination({ page: 9, count: 240 });
      expect(last.getByRole("button", { name: "Previous page" }).hasAttribute("disabled")).toBe(false);
      expect(last.getByRole("button", { name: "Next page" }).hasAttribute("disabled")).toBe(true);
    });

    test("with no rows it shows 0–0 of 0 and both buttons are disabled", () => {
      const { getByText, getByRole } = renderPagination({ page: 0, count: 0 });

      expect(getByText("0–0 of 0")).toBeTruthy();
      expect(getByRole("button", { name: "Previous page" }).hasAttribute("disabled")).toBe(true);
      expect(getByRole("button", { name: "Next page" }).hasAttribute("disabled")).toBe(true);
    });

    test("the rows-per-page select offers 25, 50 and 100 and reports a new choice", () => {
      const { getByLabelText, calls } = renderPagination({ page: 1, count: 240 });

      const select = getByLabelText("Rows per page") as HTMLSelectElement;
      expect([...select.options].map((option) => option.value)).toEqual(["25", "50", "100"]);
      expect(select.value).toBe("25");

      fireEvent.change(select, { target: { value: "50" } });

      expect(calls.rowsPerPage).toEqual([50]);
    });

    test("a rows per page that isn't one of the choices joins them, so the select shows it", () => {
      const { getByLabelText } = renderPagination({ page: 0, count: 240, rowsPerPage: 10 });

      const select = getByLabelText("Rows per page") as HTMLSelectElement;
      expect([...select.options].map((option) => option.value)).toEqual(["10", "25", "50", "100"]);
      expect(select.value).toBe("10");
    });
  });

  describe("<TableContainer />", () => {
    const classesOf = (element: Element) => element.className.split(" ");
    const stuck = css({ position: "sticky", top: "0" }).split(" ");

    function renderInContainer(containerProps: Partial<TableContainerProps> = {}) {
      return render(() => (
        <TableContainer data-testid="container" {...containerProps}>
          <Table aria-label="Orders">
            <TableHead>
              <TableRow>
                <TableHeaderCell scope="col">Order</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableHeaderCell scope="row">#1001</TableHeaderCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      ));
    }

    test("scrolls its table in both directions", () => {
      const { getByTestId } = renderInContainer();

      expect(classesOf(getByTestId("container"))).toEqual(expect.arrayContaining(css({ overflow: "auto" }).split(" ")));
    });

    // The whole <thead> sticks, so a shadow on it stays in view. Its cells and the body don't stick on their own.
    const headOf = (element: Element) => element.closest("thead")!;

    test("pins the <thead> by default, but not the rows", () => {
      const { getByRole } = renderInContainer();

      expect(classesOf(headOf(getByRole("columnheader")))).toEqual(expect.arrayContaining(stuck));
      expect(classesOf(getByRole("columnheader"))).not.toEqual(expect.arrayContaining(stuck));
      expect(classesOf(getByRole("rowheader").closest("tbody")!)).not.toEqual(expect.arrayContaining(stuck));
    });

    test("stickyHeader={false} lets the <thead> scroll away", () => {
      const { getByRole } = renderInContainer({ stickyHeader: false });

      expect(classesOf(headOf(getByRole("columnheader")))).not.toEqual(expect.arrayContaining(stuck));
    });

    test("a <thead> outside a container doesn't stick", () => {
      const { getByRole } = render(() => (
        <Table aria-label="Orders">
          <TableHead>
            <TableRow>
              <TableHeaderCell scope="col">Order</TableHeaderCell>
            </TableRow>
          </TableHead>
        </Table>
      ));

      expect(classesOf(headOf(getByRole("columnheader")))).not.toEqual(expect.arrayContaining(stuck));
    });

    test('height="fill-page" fills the page below the card heading, like CardPage', () => {
      const { getByTestId } = renderInContainer({ height: "fill-page" });

      expect(classesOf(getByTestId("container"))).toEqual(
        expect.arrayContaining(
          css({
            height: "calc(100vh - 8px - 46px - 56px)",
            "@xl": { height: "calc(100vh - 16px - 56px)" },
          }).split(" "),
        ),
      );
    });

    test("a custom height is used as given", () => {
      const { getByTestId } = renderInContainer({ height: "400px" });

      const container = getByTestId("container");
      expect(classesOf(container)).toContain(css({ height: "var(--table-height)" }));
      expect(container.style.getPropertyValue("--table-height")).toBe("400px");
    });
  });
});
