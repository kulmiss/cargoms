/** "1 box", "3 boxes". Give the word for many when it is not just the word with an "s". */
export function many(n: number, one: string, more = `${one}s`): string {
  return `${n} ${n === 1 ? one : more}`;
}
