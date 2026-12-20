import "@/design-engine/css/main.css";
import { createEffect, createMemo, createSignal, flush, For, onSettled, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { RiSystemCloseLine, RiSystemMenuLine, RiBuildingsHome4Line } from "solid-icons/ri";
import { css, elementStyles, theme, type StyleObject } from "@/design-engine";
import { 
  Button,
  ButtonLink,
  Checkbox,
  CurrencyInput,
  FieldWrapper,
  Link,
  Modal,
  ModalBody,
  ModalFooter,
  RadioButton,
  // Begin Table Components
  createPagination,
  createRowSelection,
  DataTable,
  type Column,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableHeaderCell,
  TableRow,
  // End Table Components
  TextInput,
  ThemePicker,
  applyThemeChoice,
  readThemeChoice,
  THEME_STORAGE_KEY,
  // Component Utility Functions
  formatIntegerToCurrency,
} from "@/components";

// The playground shows every Design Engine Component in one page, so you can check a change without an app.
// It isn't in registry.json, so `dsngn copy` never copies it. Each registry component needs a section here:
// Playground.test.tsx fails when one is missing. Add it to the `sections` list above Playground(), in any order: the
// page sorts the sections by name and builds the sidebar links from the same list. The page is server-rendered, as
// apps are, so Playground.ssr.test.ts checks that every section renders on the server too.

const { borders, boxShadows, breakpoints, colors, sizes, transitions } = theme;

const iconButtonStyles = {
  display: "flex",
  padding: "0",
  backgroundColor: "transparent",
  border: "none",
  color: colors.textColor,
  cursor: "pointer",
  "@xl": { display: "none" },
} satisfies StyleObject;

// Below @xl, a full-screen drawer that slides in from the left. From @xl up, the sidebar column.
const drawerStyles = {
  position: "fixed",
  top: "0",
  width: "100%",
  height: "100%",
  overflowY: "auto",
  backgroundColor: colors.surfaceBackgroundColor,
  zIndex: "1000",
  transition: "left 0.25s ease",
  // Reduced-motion users get the drawer at once, without the slide.
  "@reducedMotion": { transition: "none" },
  "@xl": {
    position: "static",
    // height: "auto",
    // minHeight: "0",
    borderRight: borders.surfaceInternalBorder,
  },
} satisfies StyleObject;

const drawerOpenStyles = { left: "0" } satisfies StyleObject;
const drawerClosedStyles = { left: "-110vw" } satisfies StyleObject;

const navGroupHeadingStyles = {
  margin: "0",
  paddingInline: sizes[4],
  paddingTop: sizes[4],
  paddingBottom: sizes[2],
  fontSize: sizes[4],
} satisfies StyleObject;

const navListStyles = {
  margin: "0",
  padding: "0",
  listStyle: "none",
} satisfies StyleObject;

const navLinkStyles = {
  display: "block",
  paddingBlock: sizes[2],
  paddingInline: sizes[4],
} satisfies StyleObject;

// `position: relative` makes main the box that absolutely positioned elements in the sections, like the Price input's
// hidden description, are placed against. They then stay inside main's scroll box instead of making the page taller
// than the screen, which would let the window scroll the header away at @xl.
const mainStyles = {
  position: "relative",
  display: "flex",
  flexDirection: "column",
  gap: sizes[8],
  padding: sizes[4],
  "@xl": { minHeight: "0", overflowY: "auto" },
} satisfies StyleObject;

// Keeps the sections from getting wider than the @lg breakpoint on large screens.
const sectionListStyles = {
  display: "flex",
  flexDirection: "column",
  gap: sizes[8],
  width: "100%",
  maxWidth: breakpoints.lg,
  marginInline: "auto",
} satisfies StyleObject;

const sectionStyles = {
  display: "flex",
  flexDirection: "column",
  gap: sizes[4],
  padding: sizes[4],
  backgroundColor: colors.surfaceBackgroundColor,
  border: borders.surfaceWrapperBorder,
  borderRadius: borders.borderRadius,
} satisfies StyleObject;

const sectionHeadingStyles = {
  margin: "0",
  fontSize: sizes[5],
  // The sidebar links and the URL hash scroll to this heading. Below @xl, the margin keeps it out from under the
  // sticky header. The header gets taller as its title and Theme select wrap, so PlaygroundLayout measures it into
  // --playground-header-height, which is 0px until the first measurement. From @xl up, the header doesn't cover the
  // content, so a small gap is enough.
  scrollMarginTop: "calc(var(--playground-header-height, 0px) + 1rem)",
  "@xl": { scrollMarginTop: sizes[4] },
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
  border: borders.secondaryBorder,
  borderRadius: borders.borderRadius,
} satisfies StyleObject;

// The sidebar's groups, in the order they appear. A section's group decides which list its link goes in.
const sectionGroups = [
  { id: "components", title: "Components" },
  { id: "design-engine", title: "Design Engine" },
] as const;
type SectionGroup = (typeof sectionGroups)[number]["id"];

// One section per component folder. The heading is the folder name, the same as the registry key. Sections that
// aren't registry components show the Design Engine at work and go in the "design-engine" group.
type PlaygroundSection = { name: string; group?: SectionGroup; content: () => JSX.Element };

// An id can't contain whitespace, so "at-rule aliases" becomes "playground-at-rule-aliases".
const headingIdFor = (name: string) => `playground-${name.replaceAll(" ", "-")}`;

function Section(props: { name: string; children: JSX.Element }) {
  const headingId = () => headingIdFor(props.name);
  return (
    <section aria-labelledby={headingId()} class={css(sectionStyles)}>
      <h2 id={headingId()} class={css(sectionHeadingStyles)}>
        {props.name}
      </h2>
      {props.children}
    </section>
  );
}

const variants = ["primary", "secondary", "tertiary"] as const;
const buttonSizes = Object.keys(elementStyles.buttonSizes) as (keyof typeof elementStyles.buttonSizes)[];
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function ButtonsContent() {
  return (
    <>
      <div class={css(rowStyles)}>
        <For each={variants}>{(variant) => <Button variant={variant}>{capitalize(variant)}</Button>}</For>
      </div>
      <div
        class={css(
          rowStyles,
          {
            padding: sizes[4],
            backgroundColor: colors.primaryFillColor,
            borderRadius: borders.borderRadius,
          },
        )}
      >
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
      <div
        class={css(
          rowStyles,
          {
            padding: sizes[4],
            backgroundColor: colors.primaryFillColor,
            borderRadius: borders.borderRadius,
          },
        )}
      >
        <For each={variants}>
          {(variant) => (
            <Button variant={variant} hollow>
              {capitalize(variant)} hollow
            </Button>
          )}
        </For>
      </div>
      <div class={css(rowStyles)}>
        <For each={buttonSizes}>
          {(size) => {
            if (size.endsWith("Icon")) {
              return <Button size={size}><RiBuildingsHome4Line /></Button>;
            }
            return <Button size={size}>Size {size}</Button>;
          }}
        </For>
      </div>
      <div class={css(rowStyles)}>
        <Button isLoading>Save</Button>
        <Button disabled>Disabled</Button>
      </div>
      <Button width="100%">Full width</Button>
    </>
  );
}

function CheckboxesContent() {
  return (
    <>
      <div class={css(rowStyles)}>
        <Checkbox label="Free shipping" />
        <Checkbox label="Gift wrap" checked />
        <Checkbox label="Some sizes in stock" indeterminate />
        <Checkbox label="Discontinued" disabled />
      </div>
    </>
  );
}

function FieldWrappersContent() {
  return (
    <>
      <FieldWrapper label="Sku" description="FieldWrapper around a native input" error="Sku is required">
        {(control) => <input {...control} class={css(nativeInputStyles)} />}
      </FieldWrapper>
    </>
  );
}

function InputsContent() {
  const [price, setPrice] = createSignal(8999, { name: "Playground.price" });

  return (
    <>
      <TextInput label="Product name" description="As shown in the storefront" value="Trail Running Shoes" />
      <TextInput label="Brand" error="Brand is required" />
      <CurrencyInput label="Price" value={price()} onValueChange={setPrice} />
      <p>Saved price: {formatIntegerToCurrency(price())}</p>
    </>
  );
}

function LinksContent() {
  return (
    <>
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
    </>
  );
}

function ModalsContent() {
  const [open, setOpen] = createSignal(false, { name: "Playground.modalOpen" });

  return (
    <>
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
    </>
  );
}

function RadioButtonsContent() {
  return (
    <>
      <fieldset class={css(rowStyles)}>
        <legend>Size</legend>
        <For each={["Small", "Medium", "Large"]}>
          {(size) => <RadioButton name="size" value={size} checked={size === "Medium"} />}
        </For>
      </fieldset>
    </>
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

function TablesContent() {
  const selection = createRowSelection();
  const pagination = createPagination({ rowsPerPage: 5, rowsPerPageOptions: [5, 10] });
  const footwear = products.filter((p) => p.category === "Footwear");

  return (
    <>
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
    </>
  );
}

// The menu lines up with the picker's right edge and opens to the left, so the picker goes on the right.
const themeRowStyles = { display: "flex", justifyContent: "flex-end" } satisfies StyleObject;

function ThemePickerContent() {
  // An app applies the saved choice before first paint, with prePaintScript in its <head>. The playground has no
  // document of its own to put the script in, so it applies the choice here, once the page settles.
  onSettled(() => {
    applyThemeChoice(document.documentElement, readThemeChoice(() => window.localStorage, THEME_STORAGE_KEY));
  });

  return (
    <div class={css(themeRowStyles)}>
      <ThemePicker />
    </div>
  );
}

// The badge switches to the primary colors when the OS asks for reduced motion, so you can check that an
// "@reducedMotion" style reaches the page. Turn it on in the OS settings, or in Chrome DevTools under Rendering >
// "Emulate CSS media feature prefers-reduced-motion". Its rule comes after the breakpoint rules, so it wins at every
// screen size.
const motionBadgeStyles = {
  alignSelf: "flex-start",
  padding: `${sizes[1]} ${sizes[3]}`,
  border: borders.secondaryBorder,
  borderRadius: borders.borderRadius,
  backgroundColor: colors.tertiaryFillColor,
  color: colors.tertiaryTextColor,
  "@md": { backgroundColor: colors.secondaryFillColor, color: colors.secondaryTextColor },
  "@reducedMotion": { backgroundColor: colors.primaryFillColor, color: colors.primaryTextColor },
} satisfies StyleObject;

// Not a registry component. It shows the theme's atRuleAliases at work.
function AtRuleAliasesContent() {
  return (
    <>
      <p class={css(motionBadgeStyles)}>Trail Running Shoes: this badge has the primary button colors when reduced motion is on</p>
    </>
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
  border: borders.secondaryBorder,
  borderRadius: borders.borderRadius,
  "&::before": {
    content: '""',
    width: sizes[3],
    height: sizes[3],
    backgroundColor: colors.primaryFillColor,
    transform: "scale(0)",
    transition: transitions.transform,
    "@reducedMotion": { transition: "none" },
  },
  "&:checked": { "&::before": { transform: "scale(1)" } },
  "&:hover:not(:disabled)": { boxShadow: boxShadows.surface },
  "&:disabled": { opacity: "0.5", cursor: "not-allowed" },
} satisfies StyleObject;

// A nested alias. From the "@md" breakpoint up, the card lifts on hover. "@reducedMotion" is the outer alias, so its
// rule sorts with "@reducedMotion", after every breakpoint rule. So with reduced motion on, the card still lifts on wide
// screens, without the transition. See "How nested aliases sort" in the design-engine README.
const liftCardStyles = {
  padding: sizes[4],
  border: borders.secondaryBorder,
  borderRadius: borders.borderRadius,
  "@md": {
    transition: transitions.transform,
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
  borderRadius: borders.borderRadius,
  opacity: "1",
  transform: "translateY(0)",
  transition: "opacity 300ms ease-out, transform 300ms ease-out",
  "@starting": { opacity: "0", transform: `translateY(${sizes[2]})` },
  "@reducedMotion": { transition: "none" },
} satisfies StyleObject;

// Not a registry component. It shows "&" nesting, nested aliases, and "@starting" at work.
function NestingContent() {
  const [showPanel, setShowPanel] = createSignal(false, { name: "Playground.showPanel" });

  return (
    <>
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
    </>
  );
}

// What the sidebar needs from a section: its heading's text and id, and its group.
type ResolvedSection = PlaygroundSection & { headingId: string; group: SectionGroup };

// Fills in each section's heading id and group, and sorts the sections by name. It reads the list, not the rendered
// page, so the server and the browser sort the same way and render the same markup.
function resolveSections(sections: PlaygroundSection[]): ResolvedSection[] {
  return sections
    .map((section) => ({ ...section, headingId: headingIdFor(section.name), group: section.group ?? "components" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// The id in a URL hash, such as "playground-tables" in "#playground-tables". A hash that isn't valid percent-encoding,
// such as "#%E0%A4", can't name a heading, so it gives "".
function decodeHash(hash: string) {
  try {
    return decodeURIComponent(hash.slice(1));
  }
  catch {
    return "";
  }
}

// Lays out the page: a mobile header, a sidebar of links to the sections, and the sections, sorted by name within their
// group. The sidebar links come from the same sorted sections, so a new section gets a link with no other change.
function PlaygroundLayout(props: { sections: PlaygroundSection[] }) {
  const sections = createMemo(() => resolveSections(props.sections), { name: "Playground.sections" });
  const grouped = createMemo(
    () => sectionGroups.map((group) => ({ ...group, sections: sections().filter((s) => s.group === group.id) })),
    { name: "Playground.groupedSections" },
  );

  // Below @xl the sidebar is a drawer, closed by default. From @xl up it is always open.
  const [isMenuOpen, setIsMenuOpen] = createSignal(false, { name: "Playground.isMenuOpen" });
  const [isDesktop, setIsDesktop] = createSignal(false, { name: "Playground.isDesktop" });
  const isMobileMenuOpen = () => isMenuOpen() && !isDesktop();

  let layoutWrapper!: HTMLDivElement;
  let headerOuterEl!: HTMLElement;
  let drawerEl!: HTMLElement;
  let navEl!: HTMLElement;
  let menuButtonEl!: HTMLButtonElement;
  let closeButtonEl!: HTMLButtonElement;

  onSettled(() => {
    // matchMedia takes the query without "@media", so it uses the same condition as the @xl rules.
    const mediaQuery = window.matchMedia(theme.atRuleAliases["@xl"].replace(/^@media\s+/, ""));
    setIsDesktop(mediaQuery.matches);
    setIsMenuOpen(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
      setIsMenuOpen(event.matches);
    };
    mediaQuery.addEventListener("change", handleChange);

    // The section headings' scroll-margin-top reads the header's height, which changes as the header wraps. The
    // observer reports it after the browser's own layout, so nothing here makes the browser lay out the page early.
    // The page renders after the browser has looked for the hash's element, so the scroll to it waits for the first
    // report: by then the headings' margin clears the header.
    let isFirstReport = true;
    const headerObserver = new ResizeObserver(([entry]) => {
      layoutWrapper.style.setProperty("--playground-header-height", `${entry.borderBoxSize[0].blockSize}px`);
      if (!isFirstReport) return;
      isFirstReport = false;
      const target = document.getElementById(decodeHash(window.location.hash));
      if (target) target.scrollIntoView();
    });
    headerObserver.observe(headerOuterEl);

    return () => {
      mediaQuery.removeEventListener("change", handleChange);
      headerObserver.disconnect();
    };
  });

  createEffect(
    () => isMobileMenuOpen(),
    (open) => {
      if (!open) return;

      // Each open starts at the top of the link list. The drawer is the element that scrolls.
      drawerEl.scrollTop = 0;

      // Stops the page behind the drawer from scrolling, the same way the Modal does.
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";

      // Moves focus into the drawer.
      closeButtonEl.focus();

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") setIsMenuOpen(false);
      };
      document.addEventListener("keydown", handleKeyDown);

      // Runs when the drawer closes, when the screen widens to @xl, and when the page unmounts.
      return () => {
        document.body.style.overflow = originalOverflow;
        document.removeEventListener("keydown", handleKeyDown);
        // Returns focus to the menu button, unless the user already moved focus somewhere else. It focuses the button
        // itself rather than the element that had focus on open, because Safari doesn't focus a button you click.
        const active = document.activeElement;
        if (!active || active === document.body || navEl.contains(active)) menuButtonEl.focus();
      };
    },
    { name: "Playground.mobileMenu" },
  );

  // From @xl up, the browser follows the bookmark link. In the drawer, the page behind it is inert and can't
  // scroll, so the drawer closes first, then the section scrolls into view and its hash goes in the URL.
  function handleLinkClick(event: MouseEvent & { currentTarget: HTMLAnchorElement }, section: ResolvedSection) {
    if (!isMobileMenuOpen()) return;
    event.preventDefault();
    flush(() => setIsMenuOpen(false));
    // Clicking the link to the section already in the URL adds no history entry, the same as a browser does.
    if (window.location.hash !== `#${section.headingId}`) window.history.pushState(null, "", `#${section.headingId}`);
    document.getElementById(section.headingId)?.scrollIntoView();
  }

  return (
    <div
      ref={layoutWrapper}
      // Below @xl, the page scrolls as a whole under a sticky header. From @xl up, the page is the height of the screen:
      // the header spans the top, and the sidebar and the content each scroll on their own below it.
      class={css({
        "@xl": {
          display: "grid",
          gridTemplateColumns: "20% 1fr",
          // gridTemplateRows: "auto 1fr",
          height: "100vh",
        },
      })}
    >
      {/* `inert` keeps keyboard and screen reader users out of the page behind the open drawer. */}
      <header
        ref={headerOuterEl}
        inert={isMobileMenuOpen()}
        class={css({
          position: "sticky",
          top: "0",
          zIndex: "100",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: sizes[4],
          paddingBlock: sizes[2],
          paddingInline: sizes[4],
          backgroundColor: colors.surfaceBackgroundColor,
          boxShadow: boxShadows.surface,
          "@xl": {
            display: "none",
          },
        })}
      >
        <div
          id="header-inner-el"
          class={css({
            width: "100%",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          })}
        >
          <button
            ref={menuButtonEl}
            type="button"
            aria-label="Sections menu"
            aria-expanded={isMenuOpen() ? "true" : "false"}
            aria-controls="playground-nav"
            class={css(iconButtonStyles)}
            onClick={() => setIsMenuOpen(!isMenuOpen())}
          >
            <RiSystemMenuLine size={30} aria-hidden="true" />
          </button>
          {/* The sticky header covers the top of the page below @xl, so it drops the h1's margin to stay short. */}
          <h1
            class={css({ 
              margin: "0",
              fontSize: theme.sizes[8],
            })}
          >
            Design Engine
          </h1>
          <button
            class={css({
              pointerEvents: "none",
              color: "transparent",
              "@xl": { display: "none" },
            })}
            disabled
          >
            <RiSystemMenuLine size={30} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* When the drawer is closed, its links sit off screen, so `inert` takes them out of the tab order. */}
      <aside
        ref={drawerEl}
        inert={!isMenuOpen()}
        class={css(drawerStyles, isMenuOpen() ? drawerOpenStyles : drawerClosedStyles)}
      >
        <nav
          ref={navEl}
          id="playground-nav"
          class={css({
            display: "flex",
            flexDirection: "column",
            minHeight: "100%",
          })}
          aria-label="Sections"
        >
          
          <div
            id="nav-header-el"
            class={css({
              width: "100%",
              display: "flex",
              justifyContent: "space-around",
              alignItems: "center",
            })}
          >
            <button
              ref={closeButtonEl}
              type="button"
              aria-label="Close menu"
              class={css(iconButtonStyles, { margin: sizes[4] })}
              onClick={() => setIsMenuOpen(false)}
            >
              <RiSystemCloseLine size={30} aria-hidden="true" />
            </button>
            <h1
              class={css({ 
                margin: "0",
                fontSize: theme.sizes[8],
              })}
            >
              Design Engine
            </h1>
            <button
              class={css({
                pointerEvents: "none",
                color: "transparent",
                "@xl": { display: "none" },
              })}
              disabled
            >
              <RiSystemCloseLine size={30} aria-hidden="true" />
            </button>
          </div>
          
          <For each={grouped()}>
            {(group) => (
              <>
                <h2 id={`playground-nav-group-${group.id}`} class={css(navGroupHeadingStyles)}>
                  {group.title}
                </h2>
                <ul aria-labelledby={`playground-nav-group-${group.id}`} class={css(navListStyles)}>
                  <For each={group.sections}>
                    {(section) => (
                      <li>
                        <a
                          href={`#${section.headingId}`}
                          class={css(navLinkStyles)}
                          onClick={(event) => handleLinkClick(event, section)}
                        >
                          {section.name}
                        </a>
                      </li>
                    )}
                  </For>
                </ul>
              </>
            )}
          </For>
          <div
            id="theme-picker-wrapper"
            class={css({
              marginTop: "auto",
              position: "sticky",
              bottom: "0",
              zIndex: "100",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              flexWrap: "wrap",
              gap: sizes[4],
              paddingBlock: sizes[2],
              paddingInline: sizes[4],
              backgroundColor: colors.surfaceBackgroundColor,
              boxShadow: boxShadows.surface,
            })}
          >
            Theme <ThemePicker />
          </div>
        </nav>
      </aside>

      <main inert={isMobileMenuOpen()} class={css(mainStyles)}>
        <div class={css(sectionListStyles)}>
          <For each={grouped()}>
            {(group) => (
              <For each={group.sections}>
                {(section) => {
                  // Rendered as a component, not called, so its body runs untracked and a signal it reads there
                  // doesn't re-create the section.
                  const Content = section.content;
                  return (
                    <Section name={section.name}>
                      <Content />
                    </Section>
                  );
                }}
              </For>
            )}
          </For>
        </div>
      </main>
    </div>
  );
}

// Every section, with the content its function renders. The page sorts them, so a new one can go anywhere here.
const sections: PlaygroundSection[] = [
  { name: "buttons", content: ButtonsContent },
  { name: "checkboxes", content: CheckboxesContent },
  { name: "field-wrappers", content: FieldWrappersContent },
  { name: "inputs", content: InputsContent },
  { name: "links", content: LinksContent },
  { name: "modals", content: ModalsContent },
  { name: "radio-buttons", content: RadioButtonsContent },
  { name: "tables", content: TablesContent },
  { name: "theme-picker", content: ThemePickerContent },
  { name: "at-rule aliases", group: "design-engine", content: AtRuleAliasesContent },
  { name: "nesting", group: "design-engine", content: NestingContent },
];

export default function Playground() {
  return <PlaygroundLayout sections={sections} />;
}
