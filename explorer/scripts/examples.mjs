import { readFile, writeFile } from "node:fs/promises";
const { examples, branches } = JSON.parse(
  await readFile(".cache/recordings.json", "utf8"),
);
await writeFile("src/examples.json", JSON.stringify(examples));
await writeFile("src/branches.json", JSON.stringify(branches));
