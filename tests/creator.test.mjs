import { test } from "node:test";
import assert from "node:assert/strict";
import { srdHack } from "./_stubs.mjs";

const { checkCreation } = await import("../module/apps/character-creator.mjs");
const keys = r => r.problems.map(p => p.key.split(".").at(-1));

test("dice pool creation budgets", () => {
  const h = srdHack({ archetypes: [{ key: "scout", label: "Scout", description: "", keyAttribute: "agility", skills: ["observation", "stealth"], specialties: [], attributeMods: {}, gear: "" }] });
  const skills = Object.fromEntries(h.skills.map(s => [s.key, 0]));
  Object.assign(skills, { observation: 3, stealth: 3 });
  for (const k of h.skills.map(s => s.key).filter(k => !["observation", "stealth"].includes(k)).slice(0, 4)) skills[k] = 1;
  const ok = checkCreation(h, { archetype: "scout", attributes: { strength: 3, agility: 5, wits: 3, empathy: 3 }, skills, specialties: ["x"] });
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.attributeLeft, 0);
  assert.equal(ok.skillLeft, 0);

  const bad = checkCreation(h, { archetype: "scout", attributes: { strength: 5, agility: 4, wits: 1, empathy: 3 }, skills: { melee: 2 }, specialties: [] });
  assert.ok(keys(bad).includes("AttributeRange"), "5 only allowed in the key attribute, 1 below the minimum");
  assert.ok(keys(bad).includes("SkillMax"), "non-archetype skills cap at 1");
  assert.ok(keys(bad).includes("SkillPoints"));
  assert.ok(keys(bad).includes("Specialty"));
});

test("creation options change the budget", () => {
  const h = srdHack({ creation: { options: [{ label: "young", attributePoints: 10, skillPoints: 8, note: "", elements: {} }] } });
  const r = checkCreation(h, { option: "young", attributes: { strength: 3, agility: 3, wits: 2, empathy: 2 }, skills: {}, specialties: ["x"] });
  assert.equal(r.attributeLeft, 0);
  assert.equal(r.skillLeft, 8);
});

test("step dice creation", () => {
  const h = srdHack({ dice: { system: "step" }, specialties: { list: [] }, modules: { specialties: false } });
  const attributes = { strength: 10, agility: 10, wits: 10, empathy: 8 };
  const skills = Object.fromEntries(h.skills.map(s => [s.key, 0]));
  Object.assign(skills, { melee: 10, force: 8, stamina: 8, observation: 6, insight: 6, healing: 6 });
  const ok = checkCreation(h, { attributes, skills });
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.attributeLeft, 0);

  const lowered = checkCreation(h, { attributes: { strength: 12, agility: 10, wits: 10, empathy: 6 }, skills });
  assert.equal(lowered.attributeLeft, 0, "lowering one attribute buys one more increase");

  const twice = checkCreation(h, { attributes: { strength: 6, agility: 6, wits: 12, empathy: 12 }, skills });
  assert.ok(keys(twice).includes("StepDecrease"));

  const tooMany = checkCreation(h, { attributes, skills: { ...skills, mobility: 10 } });
  assert.ok(keys(tooMany).includes("StepSkills"), "only one skill at B");
});
