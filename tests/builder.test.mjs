import { test } from "node:test";
import assert from "node:assert/strict";
import { srdHack } from "./_stubs.mjs";

const { ALL_STEPS, stepsFor, reviewHack, tableGap, parseMods, formatMods, slugify } = await import("../module/apps/hack-builder.mjs");
const { SRD_TRACKS } = await import("../module/data/hack.mjs");

test("steps follow the modules", () => {
  const h = srdHack();
  assert.equal(ALL_STEPS[0], "modules", "picking modules comes first");
  assert.equal(ALL_STEPS.at(-1), "review");
  assert.ok(!stepsFor(h).includes("magic"));
  h.modules.magic = true;
  h.modules.travel = true;
  assert.deepEqual(stepsFor(h), ALL_STEPS);
});

test("the SRD defaults pass review", () => {
  assert.deepEqual(reviewHack(srdHack()), []);
  assert.deepEqual(reviewHack(srdHack({ dice: { system: "step" }, harm: { tracks: structuredClone(SRD_TRACKS.step) } })), []);
});

test("review catches broken hacks", () => {
  const keys = h => reviewHack(h).map(p => p[0]);
  const h = srdHack();
  h.skills[0].attribute = "nope";
  h.harm.tracks[0].formula = "ceil((strength + ";
  h.harm.crits.physical.rows = h.harm.crits.physical.rows.filter(r => r.min !== 23);
  h.push.cost = "stressDice";
  h.archetypes = [{ key: "a", label: "A", keyAttribute: "luck", skills: ["flying"], specialties: [], attributeMods: {}, gear: "" }];
  h.attributes.push({ ...h.attributes[0] });
  const found = keys(h);
  for (const k of ["SkillAttribute", "Formula", "Gap", "StressElement", "ArchetypeAttribute", "ArchetypeSkill", "AttributeKeys"]) {
    assert.ok(found.includes(`YZE.Builder.Check.${k}`), k);
  }
  const c = srdHack({ harm: { model: "conditions" } });
  assert.ok(keys(c).includes("YZE.Builder.Check.ConditionsOff"));
  const m = srdHack({ modules: { magic: true }, magic: { wpElement: "mana" } });
  assert.ok(keys(m).includes("YZE.Builder.Check.WpElement"));
});

test("table gaps", () => {
  const rows = (a, b) => ({ min: a, max: b });
  assert.equal(tableGap("1d6", [rows(1, 3), rows(4, 6)]), 0);
  assert.equal(tableGap("1d6", [rows(1, 3), rows(5, 6)]), 4);
  assert.equal(tableGap("2d6", [rows(2, 12)]), 0);
  assert.equal(tableGap("d66", [rows(11, 36), rows(41, 66)]), 0, "37-40 cannot be rolled on a D66");
  assert.equal(tableGap("D66", [rows(11, 36), rows(42, 66)]), 41);
  assert.equal(tableGap("1d6 + 2", []), 0, "unsupported formulas are not checked");
});

test("modifier text and keys", () => {
  assert.deepEqual(parseMods("strength: 1, wits -1; empathy=+2"), { strength: 1, wits: -1, empathy: 2 });
  assert.equal(formatMods({ strength: 1, wits: -1 }), "strength: +1, wits: -1");
  assert.deepEqual(parseMods(formatMods({ a: 2, b: -3 })), { a: 2, b: -3 });
  assert.equal(slugify("Animal Handling"), "animalHandling");
  assert.equal(slugify("Café Noir!"), "cafeNoir");
  assert.equal(slugify("  "), "key");
});

test("switching on rules adds the resources they need", async () => {
  const { ensureRequiredElements } = await import("../module/apps/hack-builder.mjs");
  const h = srdHack({ modules: { magic: true }, push: { cost: "stressDice" } });
  assert.ok(reviewHack(h).length > 0);
  assert.deepEqual(ensureRequiredElements(h).sort(), ["stress", "willpower"]);
  assert.deepEqual(ensureRequiredElements(h), [], "nothing added twice");
  assert.deepEqual(reviewHack(h), []);
  const doom = srdHack({ push: { cost: "doom" } });
  ensureRequiredElements(doom);
  assert.equal(doom.element("doom").scope, "gm");
});
