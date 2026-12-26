"use client";
// Phones and tablets: call a customer, or open WhatsApp, with one tap. It uses the worker's own phone and WhatsApp:
// the system sends nothing and saves nothing.
import { MessageCircle, Phone } from "lucide-react";
import { useApp } from "./app-context";
import { LinkButton, clsx } from "./ui";

/** WhatsApp wants the full number with the country code, only digits: 251911000000. */
export const whatsappLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

export function ContactButtons({
  name,
  phone,
  small,
  className,
}: {
  name: string;
  phone: string;
  /** Only the pictures, for lists. */
  small?: boolean;
  className?: string;
}) {
  const { on } = useApp();
  if (!on("contact_buttons") || !phone) return null;
  return (
    <div className={clsx("no-print flex gap-2 lg:hidden", !small && "flex-wrap", className)}>
      <LinkButton
        file
        href={`tel:${phone}`}
        size="sm"
        className="min-h-10"
        icon={<Phone className="h-4 w-4" />}
        aria-label={`Call ${name}`}
      >
        {!small && "Call"}
      </LinkButton>
      <LinkButton
        file
        href={whatsappLink(phone)}
        target="_blank"
        rel="noreferrer"
        size="sm"
        variant="success"
        className="min-h-10"
        icon={<MessageCircle className="h-4 w-4" />}
        aria-label={`WhatsApp ${name}`}
      >
        {!small && "WhatsApp"}
      </LinkButton>
    </div>
  );
}
