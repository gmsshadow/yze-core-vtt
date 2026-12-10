import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SchemaField, srdHack, validate } from "./_stubs.mjs";

const { HackData, MODULES } = await import("../module/data/hack.mjs");
const actors = await import("../module/data/actors.mjs");

test("hack schema builds with SRD defaults", () => {
  const h = srdHack();
  assert.equal(h.dice.system, "pool");
  assert.deepEqual(h.attributes.map(a => a.key), ["strength", "agility", "wits", "empathy"]);
  assert.equal(h.skills.length, 12);
  assert.ok(h.skills.every(s => h.attributeMap[s.attribute]), "every skill has a real attribute");
  assert.deepEqual(h.harm.tracks.map(t => t.key), ["health", "resolve"]);
  assert.equal(h.harm.crits.physical.formula, "1d66");
  assert.ok(h.specialties.list.length >= 20);
  assert.deepEqual(Object.keys(h.modules).sort(), [...MODULES].sort(), "MODULES lists every module switch");
  assert.deepEqual(validate(new SchemaField(HackData.defineSchema()), h), []);
});

test("hack helpers", () => {
  const h = srdHack();
  assert.equal(h.isStep, false);
  assert.equal(h.categoryOf("wits"), "mental");
  assert.equal(h.categoryOf("melee"), "physical");
  assert.equal(h.trackFor("mental").key, "resolve");
  assert.ok(h.specialty("  " + h.specialties.list[0].name.toUpperCase()));
});

test("actor and item schemas build", () => {
  for (const M of [actors.CharacterData, actors.NpcData, actors.VehicleData, actors.SpecialtyData, actors.GearData,
    actors.WeaponData, actors.ArmorData, actors.InjuryData, actors.SpellData]) {
    assert.doesNotThrow(() => new SchemaField(M.defineSchema()).initial(), M.name);
  }
});

test("system.json document types match the registered data models", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("../system.json", import.meta.url)));
  const src = fs.readFileSync(new URL("../module/yze.mjs", import.meta.url), "utf8");
  assert.equal(manifest.id, "yze-core");
  assert.equal(manifest.compatibility.minimum, "14");
  for (const type of [...Object.keys(manifest.documentTypes.Actor), ...Object.keys(manifest.documentTypes.Item)]) {
    assert.ok(new RegExp(`\\b${type}: \\w+Data\\b`).test(src), `${type} registered`);
  }
  for (const p of [...manifest.esmodules, ...manifest.styles, ...manifest.languages.map(l => l.path), manifest.license, manifest.readme]) {
    assert.ok(fs.existsSync(new URL(`../${p}`, import.meta.url)), `missing ${p}`);
  }
});
