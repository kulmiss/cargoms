export const GITHUB: string;
export function exists(file: string): boolean;
export function looksLikePath(text: string): boolean;
export function readCodeOf(body: string): { file: string; code: string }[];
