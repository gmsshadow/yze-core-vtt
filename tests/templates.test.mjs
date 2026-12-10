import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Handlebars from "handlebars";

const root = path.resolve(import.meta.dirname, "../templates");
const files = fs.readdirSync(root, { recursive: true }).filter(f => f.endsWith(".hbs"));
const moduleDir = path.resolve(root, "../module");
const code = fs.readdirSync(moduleDir, { recursive: true }).filter(f => f.endsWith(".mjs"))
  .map(f => fs.readFileSync(path.join(moduleDir, f), "utf8")).join("\n");

test("every template parses", () => {
  assert.ok(files.length > 30);
  for (const f of files) {
    const src = fs.readFileSync(path.join(root, f), "utf8");
    assert.doesNotThrow(() => Handlebars.precompile(src), `template ${f}`);
  }
});

test("every template referenced in code exists, and every template is preloaded", async () => {
  const refs = [...code.matchAll(/\$\{TEMPLATES\}\/([\w/-]+\.hbs)/g)].map(m => m[1]);
  for (const r of refs) assert.ok(fs.existsSync(path.join(root, r)), `missing ${r}`);
  const src = fs.readFileSync(path.join(moduleDir, "helpers/handlebars.mjs"), "utf8");
  const listed = JSON.parse(src.match(/TEMPLATE_PATHS = (\[[\s\S]*?\]);/)[1]);
  for (const p of listed) assert.ok(fs.existsSync(path.join(root, `${p}.hbs`)), `missing ${p}.hbs`);
  for (const f of files) assert.ok(listed.includes(f.replace(/\\/g, "/").replace(/\.hbs$/, "")), `${f} not preloaded`);
});

test("builder has a template for every step", async () => {
  await import("./_stubs.mjs");
  const { ALL_STEPS } = await import("../module/apps/hack-builder.mjs");
  for (const s of ALL_STEPS) assert.ok(fs.existsSync(path.join(root, "apps/builder", `${s}.hbs`)), s);
});

test("partials used in templates are registered", () => {
  const used = new Set();
  for (const f of files) for (const m of fs.readFileSync(path.join(root, f), "utf8").matchAll(/\{\{>\s*([\w.]+)/g)) used.add(m[1]);
  for (const name of used) assert.ok(["yze.stats", "yze.harm", "yze.elements", "yze.table"].includes(name), `unknown partial ${name}`);
});

test("multi-part templates have a single root element", () => {
  for (const f of files.filter(f => /^(actor|item)\//.test(f) && !f.includes("parts") || /builder\/(nav|step|footer)/.test(f))) {
    const src = fs.readFileSync(path.join(root, f), "utf8").replace(/\{\{!--[\s\S]*?--\}\}/g, "").trim();
    const tag = src.match(/^<(\w+)/)?.[1];
    assert.ok(tag, `${f} starts with an element`);
    assert.ok(src.endsWith(`</${tag}>`), `${f} ends with </${tag}>`);
  }
});

test("every YZE.* localisation key used exists in en.json", () => {
  const lang = JSON.parse(fs.readFileSync(path.resolve(root, "../lang/en.json"), "utf8"));
  const has = key => key.split(".").reduce((o, k) => o?.[k], lang) !== undefined || lang[key] !== undefined;
  const text = code + files.map(f => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
  const keys = new Set([...text.matchAll(/["'`](YZE\.[A-Za-z0-9_.]+[A-Za-z0-9_])["'`]/g)].map(m => m[1]));
  const missing = [...keys].filter(k => !has(k));
  assert.deepEqual(missing, []);
});
