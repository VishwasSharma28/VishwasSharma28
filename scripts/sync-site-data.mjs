// Copies generated data + preview assets into site/public so Vite serves them.
// Runs automatically before `dev` and `build`. Missing files are skipped, so a
// fresh checkout (before the first workflow run) still builds.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "site", "public");

for (const [from, to, only] of [
  ["data", "data", (f) => f.endsWith(".json")],
  ["assets", "assets", (f) => /\.(png|gif|svg)$/.test(f)],
]) {
  const src = join(root, from);
  const dest = join(pub, to);
  rmSync(dest, { recursive: true, force: true });
  if (!existsSync(src)) continue;
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true, filter: (p) => p === src || only(p) });
}
console.log("synced data + assets → site/public");
