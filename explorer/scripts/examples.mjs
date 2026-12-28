import { readFile, writeFile } from "node:fs/promises";
const all = JSON.parse(await readFile(".cache/all.json", "utf8"));
const selected = [2, 8, 5, 4, 1, 9, 11].map((i) => all[i]);
await writeFile("src/examples.json", JSON.stringify(selected));
