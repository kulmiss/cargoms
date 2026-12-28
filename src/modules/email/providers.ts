// The quick choices in Settings > Email. They fill in the server of the email company.
// "login" = what to type as the login name. address = the same as the email address.

export type ProviderKey = "gmail" | "hostinger" | "brevo" | "other";
export type Provider = {
  key: ProviderKey;
  label: string;
  host: string;
  port: number;
  login: "address" | "own";
  /** What the secret is called there, and how to get it. */
  secret: string;
  help: string;
};

export const PROVIDERS: Provider[] = [
  {
    key: "gmail",
    label: "Gmail",
    host: "smtp.gmail.com",
    port: 465,
    login: "address",
    secret: "App password",
    help: "Do not use your normal Gmail password. Turn on 2-Step Verification in your Google account, then make an App password there (16 letters) and paste it here. Gmail sends to about 500 people a day at most.",
  },
  {
    key: "hostinger",
    label: "Hostinger",
    host: "smtp.hostinger.com",
    port: 465,
    login: "address",
    secret: "Password of the email box",
    help: "Make an email box in Hostinger first, like reports@yourcompany.com. Type the password of this box here.",
  },
  {
    key: "brevo",
    label: "Brevo",
    host: "smtp-relay.brevo.com",
    port: 587,
    login: "own",
    secret: "SMTP key",
    help: "In Brevo, open Settings > SMTP & API. Copy the login and the SMTP key (not the API key). Your email address must be checked in Brevo too.",
  },
  {
    key: "other",
    label: "Other",
    host: "",
    port: 465,
    login: "own",
    secret: "Password or key",
    help: "Ask your email company for the SMTP server (the computer that sends emails), the port, the login and the password.",
  },
];

export const providerOf = (key: string) => PROVIDERS.find((p) => p.key === key) ?? PROVIDERS[PROVIDERS.length - 1];
