import "../design-engine/css/main.css";
import { createSignal, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { css, elementStyles, theme, type StyleObject } from "@/design-engine";
import { Button } from "@/components/buttons/Button";
import { Checkbox } from "@/components/checkboxes/Checkbox";
import { FieldWrapper } from "@/components/field-wrappers/FieldWrapper";
import { CurrencyInput } from "@/components/inputs/CurrencyInput";
import { TextInput } from "@/components/inputs/TextInput";
import { ButtonLink } from "@/components/links/ButtonLink";
import { Link } from "@/components/links/Link";
import { Modal, ModalBody, ModalFooter } from "@/components/modals/Modal";
import { RadioButton } from "@/components/radio-buttons/RadioButton";
import { createPagination, createRowSelection, DataTable, type Column } from "@/components/tables/DataTable";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/tables/Table";
import { formatIntegerToCurrency } from "@/components/utils";

// The playground shows every Fanny Pack UI component in one page, so you can check a change without an app.
// It isn't in registry.json, so `fanny-pack add` never copies it. Each registry component needs a section here:
// Playground.test.tsx fails when one is missing.

const { colors, sizes } = theme;

const pageStyles = {
  display: "flex",
  flexDirection: "column",
  gap: sizes[8],
  maxWidth: "1023px",
  marginInline: "auto",
  padding: sizes[4],
} satisfies StyleObject;

const headerStyles = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: sizes[4],
} satisfies StyleObject;

const sectionStyles = {
  display: "flex",
  flexDirection: "column",
  gap: sizes[4],
  padding: sizes[4],
  backgroundColor: colors.surfaceBackgroundColor,
  border: theme.borders.surfaceWrapperBorder,
  borderRadius: theme.borders.borderRadius,
} satisfies StyleObject;

const sectionHeadingStyles = {
  margin: "0",
  fontSize: sizes[5],
} satisfies StyleObject;

const rowStyles = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: sizes[4],
} satisfies StyleObject;

const themeLabelStyles = {
  display: "flex",
  alignItems: "center",
  gap: sizes[2],
} satisfies StyleObject;

const nativeInputStyles = {
  padding: sizes[2],
  border: theme.borders.secondaryBorder,
  borderRadius: theme.borders.borderRadius,
} satisfies StyleObject;

// One section per component folder. The heading is the folder name, the same as the registry key.
function Section(props: { name: string; children: JSX.Element }) {
  const headingId = `playground-${props.name}`;
  return (
    <section aria-labelledby={headingId} class={css(sectionStyles)}>
      <h2 id={headingId} class={css(sectionHeadingStyles)}>
        {props.name}
      </h2>
      {props.children}
    </section>
  );
}

// Sets `data-theme` on <html>, the same attribute the apps set. "system" removes it, so the OS setting applies.
function ThemeSelect() {
  function handleChange(event: Event & { currentTarget: HTMLSelectElement }) {
    const value = event.currentTarget.value;
    if (value === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", value);
  }

  return (
    <label class={css(themeLabelStyles)}>
      Theme
      <select onChange={handleChange} class={css(nativeInputStyles)}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}

const variants = ["primary", "secondary", "tertiary"] as const;
const buttonSizes = Object.keys(elementStyles.buttonSizes) as (keyof typeof elementStyles.buttonSizes)[];
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function ButtonsSection() {
  return (
    <Section name="buttons">
      <div class={css(rowStyles)}>
        <For each={variants}>{(variant) => <Button variant={variant}>{capitalize(variant)}</Button>}</For>
      </div>
      <div class={css(rowStyles)}>
        <For each={variants}>
          {(variant) => (
            <Button variant={variant} hollow>
              {capitalize(variant)} hollow
            </Button>
          )}
        </For>
      </div>
      <div class={css(rowStyles)}>
        <For each={buttonSizes}>{(size) => <Button size={size}>Size {size}</Button>}</For>
      </div>
      <div class={css(rowStyles)}>
        <Button isLoading>Saving</Button>
        <Button disabled>Disabled</Button>
      </div>
      <Button width="100%">Full width</Button>
    </Section>
  );
}

function CheckboxesSection() {
  return (
    <Section name="checkboxes">
      <div class={css(rowStyles)}>
        <Checkbox label="Free shipping" />
        <Checkbox label="Gift wrap" checked />
        <Checkbox label="Some sizes in stock" indeterminate />
        <Checkbox label="Discontinued" disabled />
      </div>
    </Section>
  );
}

function FieldWrappersSection() {
  return (
    <Section name="field-wrappers">
      <FieldWrapper label="Sku" description="FieldWrapper around a native input" error="Sku is required">
        {(control) => <input {...control} class={css(nativeInputStyles)} />}
      </FieldWrapper>
    </Section>
  );
}

function InputsSection() {
  const [price, setPrice] = createSignal(8999, { name: "Playground.price" });

  return (
    <Section name="inputs">
      <TextInput label="Product name" description="As shown in the storefront" value="Trail Running Shoes" />
      <TextInput label="Brand" error="Brand is required" />
      <CurrencyInput label="Price" value={price()} onValueChange={setPrice} />
      <p>Saved price: {formatIntegerToCurrency(price())}</p>
    </Section>
  );
}

function LinksSection() {
  return (
    <Section name="links">
      <div class={css(rowStyles)}>
        <For each={variants}>{(variant) => <Link variant={variant} href="#links">{capitalize(variant)} link</Link>}</For>
      </div>
      <div class={css(rowStyles)}>
        <For each={variants}>
          {(variant) => (
            <ButtonLink variant={variant} href="#links">
              {capitalize(variant)} button link
            </ButtonLink>
          )}
        </For>
      </div>
    </Section>
  );
}

function ModalsSection() {
  const [open, setOpen] = createSignal(false, { name: "Playground.modalOpen" });

  return (
    <Section name="modals">
      <div>
        <Button onClick={() => setOpen(true)}>Open modal</Button>
      </div>
      <Modal
        open={open()}
        onClose={() => setOpen(false)}
        title="Restock order"
        description="Order more stock of the Trail Running Shoes."
      >
        <ModalBody>
          <TextInput label="Quantity" value="48" />
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => setOpen(false)}>Place order</Button>
        </ModalFooter>
      </Modal>
    </Section>
  );
}

function RadioButtonsSection() {
  return (
    <Section name="radio-buttons">
      <fieldset class={css(rowStyles)}>
        <legend>Size</legend>
        <For each={["Small", "Medium", "Large"]}>
          {(size) => <RadioButton name="size" value={size} checked={size === "Medium"} />}
        </For>
      </fieldset>
    </Section>
  );
}

type Product = { id: string; name: string; category: string; stock: number; price: number };

const products: Product[] = [
  { id: "p1", name: "Trail Running Shoes", category: "Footwear", stock: 42, price: 12999 },
  { id: "p2", name: "Track Jacket", category: "Outerwear", stock: 18, price: 7499 },
  { id: "p3", name: "Compression Leggings", category: "Bottoms", stock: 65, price: 5499 },
  { id: "p4", name: "Moisture-Wicking Tee", category: "Tops", stock: 120, price: 2999 },
  { id: "p5", name: "Running Shorts", category: "Bottoms", stock: 0, price: 3499 },
  { id: "p6", name: "Sports Bra", category: "Tops", stock: 37, price: 4499 },
  { id: "p7", name: "Basketball Sneakers", category: "Footwear", stock: 9, price: 14999 },
  { id: "p8", name: "Cycling Gloves", category: "Accessories", stock: 54, price: 2499 },
];

const columns: Column<Product>[] = [
  { id: "name", header: "Name", cell: (p) => p.name, rowHeader: true, sortValue: (p) => p.name },
  { id: "category", header: "Category", cell: (p) => p.category, sortValue: (p) => p.category, width: "9rem" },
  { id: "stock", header: "Stock", cell: (p) => p.stock, align: "right", sortValue: (p) => p.stock, width: "6rem" },
  {
    id: "price",
    header: "Price",
    cell: (p) => formatIntegerToCurrency(p.price),
    align: "right",
    sortValue: (p) => p.price,
    width: "8rem",
  },
];

function TablesSection() {
  const selection = createRowSelection();
  const pagination = createPagination({ rowsPerPage: 5, rowsPerPageOptions: [5, 10] });
  const footwear = products.filter((p) => p.category === "Footwear");

  return (
    <Section name="tables">
      <DataTable
        aria-label="Products"
        columns={columns}
        rows={products}
        getRowId={(p) => p.id}
        selection={selection}
        pagination={pagination}
      />
      <p>Selected: {selection.ids.length}</p>
      <DataTable aria-label="Archived products" columns={columns} rows={[]} getRowId={(p) => p.id} empty="No archived products" />
      <TableContainer>
        <Table aria-label="Footwear stock" density="compact">
          <TableHead>
            <TableRow>
              <TableHeaderCell scope="col">Shoe</TableHeaderCell>
              <TableHeaderCell scope="col" align="right">
                Stock
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <For each={footwear}>
              {(p) => (
                <TableRow hover>
                  <TableHeaderCell scope="row">{p.name}</TableHeaderCell>
                  <TableCell align="right">{p.stock}</TableCell>
                </TableRow>
              )}
            </For>
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableHeaderCell scope="row">Total</TableHeaderCell>
              <TableCell align="right">{footwear.reduce((sum, p) => sum + p.stock, 0)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </TableContainer>
    </Section>
  );
}

// The badge switches to the primary colors when the OS asks for reduced motion, so you can check that an
// "@reducedMotion" style reaches the page. Turn it on in the OS settings, or in Chrome DevTools under Rendering >
// "Emulate CSS media feature prefers-reduced-motion". Its rule comes after the breakpoint rules, so it wins at every
// screen size.
const motionBadgeStyles = {
  alignSelf: "flex-start",
  padding: `${sizes[1]} ${sizes[3]}`,
  border: theme.borders.secondaryBorder,
  borderRadius: theme.borders.borderRadius,
  backgroundColor: colors.tertiaryFillColor,
  color: colors.tertiaryTextColor,
  "@md": { backgroundColor: colors.secondaryFillColor, color: colors.secondaryTextColor },
  "@reducedMotion": { backgroundColor: colors.primaryFillColor, color: colors.primaryTextColor },
} satisfies StyleObject;

// Not a registry component. It shows the theme's atRuleAliases at work.
function AtRuleAliasesSection() {
  return (
    <Section name="at-rule aliases">
      <p class={css(motionBadgeStyles)}>Trail Running Shoes: this badge has the primary button colors when reduced motion is on</p>
    </Section>
  );
}

// The styles below show "&" nesting and nested aliases. A plain native checkbox draws its own box: the "&::before"
// square grows when the box is checked. The nested "&:checked" key adds its condition to the "&::before" key's, so
// the rule is ".c:checked::before". An alias inside a pseudo-element key, such as "@reducedMotion" here, applies to
// the pseudo-element. The "&:hover:not(:disabled)" key chains two conditions in one key, so the shadow shows on
// hover only while the box is enabled. The second checkbox below is disabled, so it never gets the shadow.
const nestedCheckboxStyles = {
  appearance: "none",
  display: "grid",
  placeContent: "center",
  width: sizes[5],
  height: sizes[5],
  margin: "0",
  border: theme.borders.secondaryBorder,
  borderRadius: theme.borders.borderRadius,
  "&::before": {
    content: '""',
    width: sizes[3],
    height: sizes[3],
    backgroundColor: colors.primaryFillColor,
    transform: "scale(0)",
    transition: theme.transitions.transform,
    "@reducedMotion": { transition: "none" },
  },
  "&:checked": { "&::before": { transform: "scale(1)" } },
  "&:hover:not(:disabled)": { boxShadow: theme.boxShadows.surface },
  "&:disabled": { opacity: "0.5", cursor: "not-allowed" },
} satisfies StyleObject;

// A nested alias. From the "@md" breakpoint up, the card lifts on hover. "@reducedMotion" is the outer alias, so its
// rule sorts with "@reducedMotion", after every breakpoint rule. So with reduced motion on, the card still lifts on wide
// screens, without the transition. See "How nested aliases sort" in the design-engine README.
const liftCardStyles = {
  padding: sizes[4],
  border: theme.borders.secondaryBorder,
  borderRadius: theme.borders.borderRadius,
  "@md": {
    transition: theme.transitions.transform,
    "&:hover": { transform: `translateY(-${sizes[1]})` },
  },
  "@reducedMotion": { "@md": { transition: "none" } },
} satisfies StyleObject;

// An enter transition. "@starting" is the theme's @starting-style alias: it sets the values the panel starts from
// when it's added to the page, and the transition animates from them. Starting-style rules always win, so the
// panel starts hidden even though "opacity: 1" is set too.
const enterPanelStyles = {
  padding: sizes[4],
  backgroundColor: colors.tertiaryFillColor,
  color: colors.tertiaryTextColor,
  borderRadius: theme.borders.borderRadius,
  opacity: "1",
  transform: "translateY(0)",
  transition: "opacity 300ms ease-out, transform 300ms ease-out",
  "@starting": { opacity: "0", transform: `translateY(${sizes[2]})` },
  "@reducedMotion": { transition: "none" },
} satisfies StyleObject;

// Not a registry component. It shows "&" nesting, nested aliases, and "@starting" at work.
function NestingSection() {
  const [showPanel, setShowPanel] = createSignal(false, { name: "Playground.showPanel" });

  return (
    <Section name="nesting">
      <label class={css(themeLabelStyles)}>
        <input type="checkbox" class={css(nestedCheckboxStyles)} />
        Notify me when the Track Jacket is back in stock
      </label>
      <label class={css(themeLabelStyles)}>
        <input type="checkbox" class={css(nestedCheckboxStyles)} disabled />
        Notify me when the Trail Running Shoes are back in stock (sold out)
      </label>
      <div class={css(liftCardStyles)}>Compression Leggings: this card lifts on hover on wide screens</div>
      <div>
        <Button variant="secondary" onClick={() => setShowPanel(!showPanel())}>
          {showPanel() ? "Hide" : "Show"} size guide
        </Button>
      </div>
      <Show when={showPanel()}>
        <p class={css(enterPanelStyles)}>Size guide: the Running Shorts run small, so pick one size up.</p>
      </Show>
    </Section>
  );
}

export default function Playground() {
  return (
    <main class={css(pageStyles)}>
      <header class={css(headerStyles)}>
        <h1>Fanny Pack UI</h1>
        <ThemeSelect />
      </header>
      <ButtonsSection />
      <CheckboxesSection />
      <FieldWrappersSection />
      <InputsSection />
      <LinksSection />
      <ModalsSection />
      <RadioButtonsSection />
      <TablesSection />
      <AtRuleAliasesSection />
      <NestingSection />
    </main>
  );
}
