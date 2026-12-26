"use client";
// Windows on top of the page: Modal, SidePanel and Confirm.
import { useEffect, useState, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { X } from "lucide-react";
import { keepTabInside, useEsc, useFocusInside, useTyped, useStillPage } from "@/components/layers";
import { Button } from "@/components/ui/buttons";
import { useToast } from "@/components/ui/toast";

// ---------- Modal and side panel ----------
function Portal({ children }: { children: ReactNode }) {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m ? createPortal(children, document.body) : null;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
  noBackStep,
  cancel,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  noBackStep?: boolean;
  /** A "Cancel" button before the main button (or another word, like "Close"). */
  cancel?: boolean | string;
}) {
  if (!open) return null;
  return (
    <Portal>
      <ModalBox
        onClose={onClose}
        title={title}
        footer={
          cancel ? (
            <>
              <Button variant="secondary" onClick={onClose}>
                {cancel === true ? "Cancel" : cancel}
              </Button>
              {footer}
            </>
          ) : (
            footer
          )
        }
        wide={wide}
        noBackStep={noBackStep}
      >
        {children}
      </ModalBox>
    </Portal>
  );
}

/**
 * What every window needs: Esc and the phone's Back button close it, the cursor stays inside, Enter saves,
 * and typed text is never thrown away by a tap outside, Esc or Back.
 */
function useWindow(onClose: () => void, back = true) {
  const box = useRef<HTMLDivElement>(null);
  const [before] = useState(() => document.activeElement);
  useFocusInside(box, before);
  const { watch, typed } = useTyped();
  const toast = useToast();
  const soft = () => {
    if (!typed()) return onClose();
    toast.info("Your text is not saved yet. To close this window, press X.");
    return "stays" as const;
  };
  useEsc(true, soft, back);
  useStillPage(true);
  return {
    box: {
      ref: box,
      role: "dialog",
      "aria-modal": true,
      tabIndex: -1,
      onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
        keepTabInside(e);
        enterSaves(e);
      },
      ...watch,
    },
    outside: soft,
  };
}

/** Enter in a text box presses the main button of the window. Never a red button: those need a real press. */
function enterSaves(e: React.KeyboardEvent<HTMLElement>) {
  const t = e.target;
  if (e.key !== "Enter" || e.defaultPrevented || e.nativeEvent.isComposing || !(t instanceof HTMLInputElement)) return;
  if (!e.currentTarget.contains(t) || t.form || t.closest("[data-search],[data-now]")) return;
  if (["checkbox", "radio", "file", "button", "color"].includes(t.type)) return;
  const all = e.currentTarget.querySelectorAll<HTMLButtonElement>(
    ":scope > [data-footer] button[data-variant=primary]",
  );
  const main = all[all.length - 1];
  if (!main || main.disabled) return;
  e.preventDefault();
  main.click();
}

const CLOSE_X = "-my-1 -mr-1 rounded p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800";

function ModalBox({
  onClose,
  title,
  children,
  footer,
  wide,
  noBackStep,
}: {
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  noBackStep?: boolean;
}) {
  const id = useId();
  const win = useWindow(onClose, !noBackStep);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4 short:p-1 animate-fade-in"
      onMouseDown={win.outside}
    >
      <div
        {...win.box}
        aria-labelledby={id}
        className={clsx(
          "card outline-none flex max-h-[92dvh] short:max-h-dvh w-full flex-col rounded-b-none shadow-xl animate-pop-in sm:rounded-xl",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 short:py-1.5 dark:border-slate-800">
          <h2 id={id} className="font-semibold">
            {title}
          </h2>
          <button onClick={onClose} className={CLOSE_X} aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer && (
          <div
            data-footer
            className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 short:py-1.5 dark:border-slate-800"
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function SidePanel({
  open,
  onClose,
  title,
  children,
  footer,
  width = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  if (!open) return null;
  return (
    <Portal>
      <PanelBox onClose={onClose} title={title} footer={footer} width={width}>
        {children}
      </PanelBox>
    </Portal>
  );
}

function PanelBox({
  onClose,
  title,
  children,
  footer,
  width,
}: {
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width: string;
}) {
  const id = useId();
  const win = useWindow(onClose);
  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-950/30 animate-fade-in" onClick={win.outside} />
      <div
        {...win.box}
        aria-labelledby={id}
        className={clsx(
          "outline-none fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white shadow-2xl animate-slide-in dark:border-slate-800 dark:bg-slate-900",
          width,
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 short:py-1.5 dark:border-slate-800">
          <div id={id} role="heading" aria-level={2} className="min-w-0 font-semibold">
            {title}
          </div>
          <button onClick={onClose} className={CLOSE_X} aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer && (
          <div
            data-footer
            className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 short:py-1.5 dark:border-slate-800"
          >
            {footer}
          </div>
        )}
      </div>
    </>
  );
}

// ---------- Confirm ----------
export function Confirm({
  open,
  title,
  text,
  onYes,
  onNo,
  yes = "Yes",
  danger,
  loading,
  children,
  noBackStep,
}: {
  open: boolean;
  title: string;
  text?: ReactNode;
  onYes: () => void;
  onNo: () => void;
  yes?: string;
  danger?: boolean;
  loading?: boolean;
  children?: ReactNode;
  noBackStep?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onNo}
      noBackStep={noBackStep}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onNo}>
            No, go back
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onYes}>
            {yes}
          </Button>
        </>
      }
    >
      {text && <p className="text-sm text-slate-600 dark:text-slate-300">{text}</p>}
      {children}
    </Modal>
  );
}
