# Change these docs

The docs are normal text files (Markdown) in `developer-docs/pages`. Change them in the same pull request as the code.

```sh
npm run docs
```

Open `http://localhost:4000`. The page changes while you type.

## Where things are

| Folder or file | What it is |
| --- | --- |
| `developer-docs/pages` | All pages. The folder is the address |
| `developer-docs/pages/public/pictures` | The pictures |
| `developer-docs/.vitepress/menu.mjs` | The menu on the left |
| `developer-docs/.vitepress/theme` | The look |
| `developer-docs/notes/files.txt` | One line about each file, for the lists in part 15 |
| `developer-docs/scripts/generate.mjs` | Makes the lists in part 15 from the code |
| `developer-docs/scripts/check.mjs` | The check that GitHub runs |
| `developer-docs/scripts/pictures.mjs` | Makes the pictures |

## Add a page

1. Make the `.md` file in the right folder.
2. Add it to `developer-docs/.vitepress/menu.mjs`. The check stops when you forget it.

## Show real code

Do not copy code into a page. It gets old. Name the file and the function, and the website takes the code from the file:

````
```code-of
src/lib/money.ts # round2, toNum
```
````

Three ways:

| Write | You get |
| --- | --- |
| `file # name1, name2` | These functions, types or lists, with their comments |
| `file from "some text" to "other text"` | From the line with the first text to the line with the second |
| `file` | The whole file (only for small files) |

## Name a file

Write the full path between `` ` `` signs, like `src/lib/money.ts`. It becomes a link to GitHub. **When the file is gone, the check turns red.** That is how these docs stay true.

## Draw

A code block with the word `mermaid` becomes a drawing. How to write it: [mermaid.js.org](https://mermaid.js.org).

````
```mermaid
flowchart LR
  A[Counter] --> B[Airport]
```
````

## Pictures

```html
<Picture src="scan.webp" text="The Scan page." />
```

Make all pictures new after a change of the look. You need the test app (see [Run the tests](/tests/run)). Then, in `developer-docs`:

```sh
npm run pictures
```

Pictures show only made-up people. **Never use a picture of the real system.**

## The check

```sh
npm --prefix developer-docs run check
```

| Color | What it finds |
| --- | --- |
| **Red** | A page names a file, a function, a picture or a page that does not exist |
| **Yellow** | Something new in the code has no words in the docs yet |

The lists in part 15 are made new at each start. Never change them by hand.

## How we write

Easy English. Short sentences. Say what it is, then why, then how. More: [Rules for words](/rules/words).

::: danger Never in the docs
Passwords, keys, tokens, real phone numbers, real customers.
:::
