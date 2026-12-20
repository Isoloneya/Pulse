import { copyFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";

const dir = "dist/pulse/browser";
const html = await readFile(join(dir, "index.html"), "utf8");
assert.match(html, /<link rel="stylesheet" href="styles-[\w-]+\.css">/);
assert.doesNotMatch(html, /\sonload=/);
await copyFile(join(dir, "ngsw-worker.js"), join(dir, "pulse-worker.js"));
await copyFile(join(dir, "safety-worker.js"), join(dir, "ngsw-worker.js"));
