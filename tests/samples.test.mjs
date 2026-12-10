/** The three sample games must be expressible as hacks, and derive the right numbers. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SchemaField, srdHack, useHack, makeData, validate } from "./_stubs.mjs";
import * as samples from "./fixtures/sample-hacks.mjs";

const { HackData } = await import("../module/data/hack.mjs");
const { reviewHack, stepsFor } = await import("../module/apps/hack-builder.mjs");
const { CharacterData } = await import("../module/data/actors.mjs");
const schema = new SchemaField(HackData.defineSchema());

for (const [name, patch] of Object.entries(samples)) {
  test(`${name} fits the hack schema and passes review`, () => {
    const h = srdHack(patch);
    assert.deepEqual(validate(schema, h), []);
    assert.deepEqual(reviewHack(h), []);
    assert.ok(stepsFor(h).length >= 9);
  });
}

function character(hack, attributes, skills = {}, extra = {}) {
  useHack(hack);
  const c = makeData(CharacterData, {
    attributes: Object.fromEntries(Object.entries(attributes).map(([k, v]) => [k, { value: v, max: v }])),
    skills: Object.fromEntries(Object.entries(skills).map(([k, v]) => [k, { value: v, marked: false, usage: 0 }])),
    ...extra
  });
  c.prepareDerivedData();
  return c;
}

test("SRD dice pool: Health and Resolve", () => {
  const c = character(srdHack(), { strength: 4, agility: 3, wits: 2, empathy: 2 });
  assert.equal(c.tracks.health.max, 5);
  assert.equal(c.tracks.resolve.max, 3);
  assert.equal(c.broken, false);
});

test("Grimsbury: summed tracks and formula elements", () => {
  const h = srdHack(samples.grimsbury);
  const c = character(h, { strength: 3, agility: 2, kenning: 4, connect: 2, mystery: 3 }, { endurance: 2, will: 1, magick: 2 });
  assert.equal(c.tracks.health.max, 7);
  assert.equal(c.tracks.stress.max, 7);
  assert.equal(c.elements.magickPoints.max, 5);
  assert.equal(c.elements.luck.value, 3);
});

test("Terminal State: step dice tracks, damage and per-attribute conditions", () => {
  const h = srdHack(samples.terminalState);
  const c = character(h, { body: 10, flex: 8, tech: 12, cool: 6 }, {}, { tracks: { health: { damage: 5, bonus: 0 } }, conditions: { wounded: true, confused: true } });
  assert.equal(c.tracks.health.max, 5);
  assert.equal(c.tracks.resolve.max, 5);
  assert.equal(c.tracks.firewall.max, 5);
  assert.equal(c.tracks.health.broken, true);
  assert.equal(c.broken, true);
  assert.deepEqual(c.conditionPenalty, { body: 1, tech: 1 });
  assert.deepEqual(h.elementsFor("gm").map(e => e.key), ["edge"]);
  assert.equal(c.elements.edge, undefined, "GM pools are not on characters");
});

test("Sleepy Hollow: a fourth condition of a type breaks you", () => {
  const h = srdHack(samples.sleepyHollow);
  const physical = h.harm.conditions.filter(c => c.category === "physical").map(c => c.key);
  assert.equal(physical.length, 3, "SRD has three physical conditions");
  const attrs = { strength: 3, agility: 3, wits: 3, empathy: 3 };
  const three = character(h, attrs, {}, { conditions: Object.fromEntries(physical.map(k => [k, true])) });
  assert.equal(three.broken, false);
  assert.equal(three.conditionPenalty.strength, 3);
  assert.equal(three.conditionPenalty.wits, undefined);
  const four = character(h, attrs, {}, { conditions: { ...Object.fromEntries(physical.map(k => [k, true])), "broken-physical": true } });
  assert.equal(four.broken, true);
  assert.equal(four.conditionPenalty.strength, 3, "the broken flag is not a condition");
});
