# Developer docs

A website that explains all of CargoMS to the next developer. It runs only on your own computer.

```sh
npm run docs
```

Run this in the main folder. The website opens at http://localhost:4000. The first time it gets its own libraries, which takes about a minute.

| Folder or file | What it is |
| --- | --- |
| `pages/` | All pages |
| `.vitepress/menu.mjs` | The menu |
| `notes/files.txt` | One line about each file of the project |
| `scripts/generate.mjs` | Makes the lists (API, tables, rights, files...) from the code |
| `scripts/check.mjs` | Checks that the pages still fit the code. GitHub runs it for every change |
| `scripts/pictures.mjs` | Makes the pictures, from made-up data |

How to change a page: open the website and go to "How to...", then "Change these docs".

Never put a password, a key or a real customer in here.
