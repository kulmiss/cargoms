import { fail } from "@/lib/api";

// The first passwords every attacker tries. Compared without big letters.
const EASY = new Set(
  (
    "123456 1234567 12345678 123456789 1234567890 123123 654321 112233 121212 123321 666666 abc123 abcdef abcd1234 " +
    "password password1 password123 passw0rd qwerty qwerty123 qwertyuiop 1q2w3e4r iloveyou welcome welcome1 letmein " +
    "admin1 admin123 administrator change-me-now cargo123 ethiopia ethiopia123"
  ).split(" "),
);

/** Is this password one of the first a stranger would try? (Very common, one letter again and again, or the phone number.) */
export function easyPassword(password: string, phone: string) {
  const p = password.trim().toLowerCase();
  if (EASY.has(p) || /^(.)\1*$/.test(p)) return true;
  // The own phone number, with or without the country code.
  return /^[\d\s+-]+$/.test(p) && p.replace(/\D/g, "").slice(-9) === phone.replace(/\D/g, "").slice(-9);
}

/** For every place where a new password is set. */
export function checkNewPassword(password: string, phone: string) {
  if (easyPassword(password, phone))
    fail(
      400,
      "This password is too easy to guess. Please use another one, not 123456 or the phone number.",
      "password",
    );
}
