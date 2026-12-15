import { createEffect, createUniqueId, omit, Show } from "solid-js";
import type { ComponentProps, JSX } from "@solidjs/web";
import { RiSystemCloseLine } from "solid-icons/ri";
import { css, theme, type StyleObject } from "@/design-engine";

const { colors, sizes } = theme;

// The total space between the modal and the viewport edges, split evenly between the two sides.
// This creates the margin on the dialog element.
const viewportGap = sizes[2];

// The <dialog> has no padding, so a click on the dialog element itself is a click on the backdrop.
// The dialog's UA styles already center it with `position: fixed`, `inset: 0`, and `margin: auto`.
const dialogStyles = {
  width: "100%",
  maxWidth: `calc(100% - ${viewportGap})`,
  maxHeight: `calc(100dvh - ${viewportGap})`,
  margin: "auto",
  padding: "0",
  border: "none",
  borderRadius: theme.borders.borderRadius,
  backgroundColor: colors.surfaceBackgroundColor,
  color: colors.textColor,
  boxShadow: theme.boxShadows.popup,
  animation: theme.animations["modal-in"],
  "&::backdrop": {
    backgroundColor: "rgb(0 0 0 / 50%)",
    animation: theme.animations["backdrop-in"],
  },
  // `animateClose()` sets `data-closing` to play the exit animations before it closes the dialog.
  "&:is([data-closing])": {
    animation: theme.animations["modal-out"],
  },
  "&:is([data-closing])::backdrop": {
    animation: theme.animations["backdrop-out"],
  },
  "@lg": {
    maxWidth: theme.breakpoints.lg,
  },
} satisfies StyleObject;

// The layout lives on this inner element because `display: flex` on the <dialog> would override the UA's
// `display: none` for a closed dialog.
const contentStyles = {
  display: "flex",
  flexDirection: "column",
  gap: sizes[4],
  maxHeight: `calc(100dvh - ${viewportGap})`,
  padding: sizes[4],
} satisfies StyleObject;

const headerStyles = {
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: sizes[4],
} satisfies StyleObject;

const titleStyles = {
  fontSize: sizes[6],
  lineHeight: sizes[8],
  marginBottom: sizes[0],
} satisfies StyleObject;

const descriptionStyles = {
  marginTop: sizes[2],
  marginBottom: sizes[0],
  color: colors.mutedTextColor,
} satisfies StyleObject;

const closeButtonStyles = {
  display: "grid",
  placeContent: "center",
  flexShrink: "0",
  padding: sizes[1],
  backgroundColor: colors.secondaryFillColor,
  border: theme.borders.secondaryBorder,
  borderRadius: "50%",
  color: colors.secondaryTextColor,
  outlineWidth: sizes[0],
  outlineStyle: theme.outlines.outlineStyle,
  outlineColor: colors.fieldOutlineColor,
  outlineOffset: theme.outlines.outlineOffset,
  cursor: "pointer",
  "&:hover": {
    backgroundColor: colors.secondaryFillColorHovered,
    boxShadow: theme.boxShadows.surface,
  },
  "&:active": {
    backgroundColor: colors.secondaryFillColorHovered,
    boxShadow: theme.boxShadows.surface,
  },
  "&:focus-visible": {
    outlineWidth: theme.outlines.outlineWidth,
  },
} satisfies StyleObject;

const bodyStyles = {
  paddingBlock: sizes[4],
  paddingInline: sizes[2],
  borderTop: theme.borders.surfaceInternalBorder,
  borderBottom: theme.borders.surfaceInternalBorder,
  overflowY: "auto",
} satisfies StyleObject;

const footerStyles = {
  display: "flex",
  flexDirection: "column",
  gap: sizes[4],
  "@sm": {
    flexDirection: "row",
    justifyContent: "end",
  },
} satisfies StyleObject;

// "class" and "style" are omitted because the component manages its own classes via css().
// "open" and "onClose" are replaced by the props below. "title" is replaced by the heading text.
type ModalProps = Omit<ComponentProps<"dialog">, "class" | "style" | "open" | "onClose" | "title"> & {
  open: boolean;
  // Runs when the user closes the modal with the close button, the Escape key, or a click on the backdrop.
  // Set `open` to false here.
  onClose: () => void;
  // The heading at the top of the modal. Screen readers announce it as the modal's name.
  title: JSX.Element;
  // Text under the heading. Screen readers announce it after the name.
  description?: JSX.Element;
  showCloseButton?: boolean;
  // Set to false for modals where a stray click would lose work, such as a form.
  closeOnBackdropClick?: boolean;
  // Styles for the <dialog>, such as a narrower `maxWidth`.
  cssOverrides?: StyleObject;
};

// A modal dialog built on the native <dialog> element. `showModal()` puts it in the top layer, makes the rest of
// the page inert, moves focus into the dialog, and returns focus to the element that opened it when it closes.
// The component catches Escape in `onCancel` so the exit animation can play first.
export function Modal(props: ModalProps) {
  const rest = omit(
    props,
    "open",
    "onClose",
    "title",
    "description",
    "showCloseButton",
    "closeOnBackdropClick",
    "cssOverrides",
    "children",
  );
  const titleId = createUniqueId();
  const descriptionId = createUniqueId();

  let dialogEl!: HTMLDialogElement;
  // True when the last pointer press started on the backdrop. A text selection that starts inside the modal and
  // ends on the backdrop fires a click on the dialog, so the click alone doesn't mean the user clicked the backdrop.
  let pressStartedOnBackdrop = false;

  createEffect(
    () => props.open,
    (open) => {
      if (!open) return;

      // When `open` turns true during the exit animation, the dialog is still open. Removing the attribute
      // cancels the exit animation, and the pending `animateClose()` sees no attribute and leaves the dialog open.
      dialogEl.removeAttribute("data-closing");
      if (!dialogEl.open) dialogEl.showModal();
      // Stops the page behind the modal from scrolling. `scrollbarGutter: stable` on <body> keeps the page from
      // shifting when the scrollbar goes away.
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";

      // Runs when `open` turns false and when the component unmounts.
      return () => {
        document.body.style.overflow = originalOverflow;
        animateClose();
      };
    },
  );

  // `close()` hides the dialog at once, so nothing could animate after it. This plays the exit animation first.
  function animateClose() {
    if (!dialogEl.open || dialogEl.hasAttribute("data-closing")) return;

    dialogEl.setAttribute("data-closing", "");
    // Only the dialog's own animations, which include its ::backdrop. A child animation, such as the loading line
    // on a Button, can run forever and would keep the modal open.
    const animations = dialogEl
      .getAnimations({ subtree: true })
      .filter((animation) => (animation.effect as KeyframeEffect | null)?.target === dialogEl);

    // `allSettled`, because a cancelled animation rejects its `finished` promise.
    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!dialogEl.hasAttribute("data-closing")) return;
      dialogEl.removeAttribute("data-closing");
      dialogEl.close();
    });
  }

  // Every way of closing the modal ends in the dialog's "close" event, so this is the one place that tells the
  // parent. When the parent closed the modal itself, `props.open` is already false and there is nothing to tell.
  function handleClose() {
    if (props.open) props.onClose();
  }

  function handleClick(event: MouseEvent) {
    if (props.closeOnBackdropClick !== false && pressStartedOnBackdrop && event.target === dialogEl) {
      animateClose();
    }
  }

  // Escape fires "cancel" before the browser closes the dialog. Chrome doesn't let the page cancel a second
  // Escape press in a row, so the dialog then closes at once and "close" still calls `onClose`.
  function handleCancel(event: Event) {
    event.preventDefault();
    animateClose();
  }

  return (
    <dialog
      {...rest}
      ref={dialogEl}
      aria-labelledby={titleId}
      aria-describedby={props.description ? descriptionId : undefined}
      onClose={handleClose}
      onCancel={handleCancel}
      onPointerDown={(event) => (pressStartedOnBackdrop = event.target === dialogEl)}
      onClick={handleClick}
      class={css(
        dialogStyles,
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
    >
      <div class={css(contentStyles)}>
        <div class={css(headerStyles)}>
          <div>
            <h2 id={titleId} class={css(titleStyles)}>
              {props.title}
            </h2>
            <Show when={props.description}>
              <p id={descriptionId} class={css(descriptionStyles)}>
                {props.description}
              </p>
            </Show>
          </div>
          <Show when={props.showCloseButton ?? true}>
            <button
              type="button"
              aria-label="Close"
              onClick={animateClose}
              class={css(closeButtonStyles)}
            >
              <RiSystemCloseLine size={24} aria-hidden="true" />
            </button>
          </Show>
        </div>
        {props.children}
      </div>
    </dialog>
  );
}

export function ModalBody(props: { children: JSX.Element }) {
  return <div class={css(bodyStyles)}>{props.children}</div>;
}

export function ModalFooter(props: { children: JSX.Element }) {
  return <div class={css(footerStyles)}>{props.children}</div>;
}
