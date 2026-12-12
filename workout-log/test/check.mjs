// Quick checks run by CI: every script parses and every file the app references exists.
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import vm from "node:vm";

const fail = (msg) => { console.error("FAIL: " + msg); process.exitCode = 1; };

// API functions and service worker
for (const f of ["api/_lib.js", "api/sessions.js", "api/state.js", "sw.js"]) {
  try { execFileSync(process.execPath, ["--check", f], { stdio: "pipe" }); console.log("ok   " + f); }
  catch (e) { fail(f + "\n" + e.stderr); }
}

// Inline script in index.html
const html = readFileSync("index.html", "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (!scripts.length) fail("index.html has no inline script");
scripts.forEach((src, i) => {
  try { new vm.Script(src, { filename: `index.html#script${i + 1}` }); console.log(`ok   index.html script ${i + 1}`); }
  catch (e) { fail(`index.html script ${i + 1}: ${e.message}`); }
});

// JSON files
for (const f of ["manifest.webmanifest", "vercel.json", "package.json"]) {
  try { JSON.parse(readFileSync(f, "utf8")); console.log("ok   " + f); } catch (e) { fail(f + ": " + e.message); }
}

// Files referenced by the page, manifest and service worker
const manifest = JSON.parse(readFileSync("manifest.webmanifest", "utf8"));
const sw = readFileSync("sw.js", "utf8");
const refs = new Set([
  ...[...html.matchAll(/(?:href|src)="\/([^"]+)"/g)].map((m) => m[1]),
  ...manifest.icons.map((i) => i.src.replace(/^\//, "")),
  ...[...sw.matchAll(/"\/([^"]+\.[a-z]+)"/g)].map((m) => m[1]),
  ...[...html.matchAll(/register\("\/([^"]+)"/g)].map((m) => m[1])
]);
for (const r of refs) existsSync(r) ? console.log("ok   /" + r) : fail("missing /" + r);

if (!process.exitCode) console.log("All checks passed.");
