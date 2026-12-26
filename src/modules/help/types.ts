export type HelpBlock =
  | { p: string } // a short paragraph
  | { steps: string[] } // numbered steps
  | { list: string[] } // a list with dots
  | { words: [string, string][] } // word and what it means
  | { tip: string } // green box: a good idea
  | { warn: string }; // yellow box: be careful

export type HelpWho = {
  /** Show if the worker has ANY of these permissions. Empty = everyone. */
  perm?: string[];
  /** Show only if this feature is ON. */
  feature?: string;
  /** Show only to the owner and the super admin. */
  ownerOnly?: boolean;
};

export type HelpTopic = HelpWho & {
  id: string;
  title: string;
  /** Short line under the title. */
  sub: string;
  part: "general" | "role";
  /** A page to open, shown as a button. */
  page?: { href: string; label: string };
  blocks: HelpBlock[];
};
