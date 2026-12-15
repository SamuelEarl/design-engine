# Modals

---

## Example usage

```tsx
import { createSignal } from "solid-js";
import { Button, Modal, ModalBody, ModalFooter } from "@/components";

function ModalExample() {
  const [open, setOpen] = createSignal(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>Open</Button>
      <Modal
        open={open()}
        onClose={() => setOpen(false)}
        title="Some Title"
        description="Some description"
      >
        <ModalBody>
          <div>
            Modal content goes here
          </div>
        </ModalBody>
        <ModalFooter>
          <Button onClick={() => setOpen(false)}>
            Close
          </Button>
        </ModalFooter>
      </Modal>
    </>
  );
}
```

<br />

## Opening and closing

`open` controls the modal. The parent keeps the open state in a signal and passes it in.

The modal calls `onClose` when the user closes it with the close button, the Escape key, or a click on the backdrop. Set `open` to false in `onClose`, or the parent's signal stays true while the modal is closed.

When the parent sets `open` to false itself, such as from a button in the footer, the modal closes and doesn't call `onClose`.

```tsx
<Modal open={open()} onClose={() => setOpen(false)} title="Delete product">
  ...
</Modal>
```

<br />

## Title and description

`title` is required. The modal renders it as an `<h2>` at the top, and screen readers announce it as the modal's name when it opens.

`description` is optional. The modal renders it as a `<p>` under the title in the muted text color, and screen readers announce it after the name.

Both take any JSX, not only strings.

```tsx
<Modal
  open={open()}
  onClose={() => setOpen(false)}
  title="Delete product"
  description={<>This deletes <strong>Blue T-Shirt</strong> and can't be undone.</>}
>
  ...
</Modal>
```

<br />

## Close button

The modal shows a close button next to the title. Set `showCloseButton` to false to hide it. Escape still closes the modal, so give the user another way to close it, such as a button in the footer.

```tsx
<Modal open={open()} onClose={() => setOpen(false)} title="Accept the terms" showCloseButton={false}>
  ...
</Modal>
```

<br />

## Backdrop click

A click on the dark area around the modal closes it. Set `closeOnBackdropClick` to false for modals where a stray click would lose work, such as a form.

If the user starts a text selection inside the modal and lets go over the backdrop, the modal stays open. Only a press that starts on the backdrop closes it.

```tsx
<Modal open={open()} onClose={() => setOpen(false)} title="Edit product" closeOnBackdropClick={false}>
  ...
</Modal>
```

<br />

## Body and footer

`ModalBody` and `ModalFooter` go inside `Modal`, after the title. Both are optional.

`ModalBody` has a border above and below it. When the content is taller than the screen, the body scrolls and the title and footer stay in view.

`ModalFooter` stacks its children on small screens. From the `@sm` breakpoint up, it puts them in a row aligned to the right.

```tsx
<Modal open={open()} onClose={() => setOpen(false)} title="Delete product">
  <ModalBody>
    <p>Are you sure?</p>
  </ModalBody>
  <ModalFooter>
    <Button variant="tertiary" onClick={() => setOpen(false)}>Cancel</Button>
    <Button onClick={deleteProduct}>Delete</Button>
  </ModalFooter>
</Modal>
```

<br />

## Focus

When the modal opens, the browser moves focus to the first focusable element inside it, which is the close button. To focus a different element, give it the `autofocus` attribute.

```tsx
<ModalBody>
  <TextInput aria-label="Product name" name="productName" autofocus />
</ModalBody>
```

When the modal closes, focus goes back to the element that opened it.

<br />

## Animation

The modal fades in and grows from 96% to full size over 200ms, and the backdrop fades in. When it closes, both fade out over 150ms and the modal shrinks back to 96%.

Every way of closing plays the exit animation, including a parent that sets `open` to false. The modal calls `onClose` after the exit animation ends, not when the user presses the button.

Users who turn on reduced motion in their system settings see no animation. A rule in `preflight.css` cuts every animation to 0.01ms for them, so the modal opens and closes at once.

The animations are `modal-in`, `modal-out`, `backdrop-in` and `backdrop-out` in `theme.ts`.

<br />

## Style overrides

The component doesn't accept `class`. Pass a style object to `cssOverrides` instead. It applies to the `<dialog>` element, and `css()` adds it last, so its values win over the built-in styles.

The modal is as wide as the screen, minus a gap, up to `theme.breakpoints.lg` from the `@lg` breakpoint up. Breakpoint rules beat plain rules, so to change the width on large screens, set it under `@lg` too.

```tsx
<Modal
  open={open()}
  onClose={() => setOpen(false)}
  title="Delete product"
  cssOverrides={{ maxWidth: "480px", "@lg": { maxWidth: "480px" } }}
>
  ...
</Modal>
```

`ModalBody` and `ModalFooter` don't accept `cssOverrides`.

<br />

## Native attributes

The standard `<dialog>` attributes (`id`, `aria-*`, `data-*`, and so on) pass through to the `<dialog>` element. The modal sets `aria-labelledby` and `aria-describedby` itself, so don't pass them.

```tsx
<Modal id="delete-product-modal" data-testid="delete-modal" open={open()} onClose={() => setOpen(false)} title="Delete product">
  ...
</Modal>
```

<br />

## Accessibility

The modal is a native `<dialog>` element, opened with `showModal()`. The browser handles these:

- Keyboard focus stays inside the modal. Tab and Shift+Tab can't reach the page behind it.
- The page behind the modal is hidden from screen readers and can't be clicked.
- Escape fires the dialog's `cancel` event. The component catches it and closes the modal after the exit animation.
- Focus moves into the modal when it opens and back to the element that opened it when it closes.
- The modal sits above every other element on the page, so it needs no `z-index`.

The component adds these:

- `aria-labelledby` points at the title, and `aria-describedby` points at the description when there is one.
- The close button has `aria-label="Close"` and `type="button"`, and its icon has `aria-hidden`.
- The close button shows an outline when it has keyboard focus.

<br />

## Implementation

`Modal.tsx` renders this structure:

```
<dialog>              dialogStyles, then cssOverrides
  <div>               contentStyles
    <div>             headerStyles
      <div>
        <h2>          titleStyles
        <p>           descriptionStyles, only when description is set
      <button>        closeButtonStyles, only when showCloseButton isn't false
    children          ModalBody (bodyStyles) and ModalFooter (footerStyles)
```

The `<dialog>` has no padding, so a click whose target is the `<dialog>` itself is a click on the backdrop. The inner `<div>` holds the padding and the flex layout. Setting `display: flex` on the `<dialog>` would override the browser's `display: none` for a closed dialog, so the modal would always show.

A `createEffect` watches `open`. When `open` turns true, it calls `showModal()` and sets `overflow: hidden` on `<body>` so the page behind the modal can't scroll. When `open` turns false or the component unmounts, it restores the original `overflow` value and calls `animateClose()`. `scrollbarGutter: stable` on `<body>` keeps the page from shifting when the scrollbar goes away.

`dialog.close()` hides the dialog at once, so nothing can animate after it. `animateClose()` sets a `data-closing` attribute on the `<dialog>`, and the `:is([data-closing])` styles switch the dialog and its backdrop to the exit animations. It then waits for those animations to finish, removes the attribute, and calls `close()`. It waits only on animations whose target is the `<dialog>`, which includes its `::backdrop`. A child animation, such as the loading line on a `Button`, can run forever and would keep the modal open.

If `open` turns true during the exit animation, the effect removes `data-closing`. That cancels the exit animation, and the pending `animateClose()` sees no attribute and leaves the dialog open.

The close button, Escape, and a backdrop click all call `animateClose()`. Escape fires the dialog's `cancel` event, and the `cancel` handler stops the browser from closing the dialog at once. Chrome doesn't let a page cancel a second Escape press in a row, so the dialog then closes without the animation.

After the animation, the dialog fires its `close` event. The `close` handler calls `onClose` only when `open` is still true, so a close that the parent started doesn't call it.

All the styles live in `Modal.tsx`, because no other component uses them.

<br />

## Props

### Modal

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `open` | `boolean` | Required | Opens the modal when true and closes it when false |
| `onClose` | `() => void` | Required | Runs when the user closes the modal. Set `open` to false here |
| `title` | `JSX.Element` | Required | The heading, and the modal's name for screen readers |
| `description` | `JSX.Element` | None | Text under the heading |
| `showCloseButton` | `boolean` | `true` | Shows the close button next to the title |
| `closeOnBackdropClick` | `boolean` | `true` | Closes the modal when the user clicks the backdrop |
| `cssOverrides` | `StyleObject` | None | Styles for the `<dialog>` that override the built-in styles |
| `children` | `JSX.Element` | None | The modal's content, usually `ModalBody` and `ModalFooter` |
| `...rest` | `Omit<ComponentProps<"dialog">, "class" \| "style" \| "open" \| "onClose" \| "title">` | None | Other `<dialog>` attributes |

### ModalBody

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `children` | `JSX.Element` | Required | The main content. It scrolls when it's taller than the screen |

### ModalFooter

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `children` | `JSX.Element` | Required | Buttons or other actions |
