"use client";
// Buttons, and links that look like buttons.
import { forwardRef, type ReactNode, type AnchorHTMLAttributes, type ButtonHTMLAttributes } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Loader2 } from "lucide-react";

// ---------- Button ----------
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
};

const buttonLook = (variant: BtnProps["variant"] = "primary", size: BtnProps["size"] = "md", className?: string) =>
  clsx(
    "inline-flex select-none items-center justify-center gap-2 rounded-lg font-medium transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60",
    size === "sm" && "min-h-8 px-3 py-1 text-xs",
    size === "md" && "min-h-10 px-4 py-1.5 text-sm",
    size === "lg" && "min-h-12 px-5 py-1.5 text-base",
    variant === "primary" && "bg-brand text-white shadow-sm hover:bg-brand-600",
    variant === "secondary" &&
      "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800",
    variant === "ghost" && "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    variant === "danger" && "bg-red-600 text-white hover:bg-red-700",
    variant === "success" && "bg-emerald-700 text-white hover:bg-emerald-800",
    className,
  );

/**
 * A link that looks like a button. A button inside a link needs the Tab key two times, and a screen reader reads it
 * two times. file = a print page or a download (not a page of the app).
 */
export function LinkButton({
  href,
  file,
  variant,
  size,
  icon,
  className,
  children,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> &
  Pick<BtnProps, "variant" | "size" | "icon"> & { href: string; file?: boolean; prefetch?: boolean }) {
  const all = { ...rest, href, className: buttonLook(variant, size, className) };
  const inside = (
    <>
      {icon}
      {children}
    </>
  );
  return file ? <a {...all}>{inside}</a> : <Link {...all}>{inside}</Link>;
}

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, onClick, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled}
      // While it works, the button does nothing. It is not "disabled": the browser would take the cursor away from it,
      // and after an error the Tab key would start again at the top of the page.
      aria-disabled={loading || undefined}
      data-variant={variant}
      onClick={(e) => (loading ? e.preventDefault() : onClick?.(e))}
      className={buttonLook(variant, size, className)}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});
