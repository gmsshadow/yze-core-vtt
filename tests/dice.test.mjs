import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPool, buildStepDice, summarise, pushMask, successesFor, ratingToSize, sizeToRating,
  attackDamage, supplyAfter, spellDice, opposed, ammoSuccesses, skillCost
} from "../module/helpers/dice-math.mjs";
import { evaluate, evaluateInt, formulaError } from "../module/helpers/formula.mjs";

const sizes = r => r.dice.map(d => d.size);

test("success values: 6+ one, 10+ two", () => {
  assert.equal(successesFor(5), 0);
  assert.equal(successesFor(6), 1);
  assert.equal(successesFor(9), 1);
  assert.equal(successesFor(10), 2);
  assert.equal(successesFor(12), 2);
});

test("ratings map to dice", () => {
  assert.equal(ratingToSize("A"), 12);
  assert.equal(ratingToSize("D"), 6);
  assert.equal(ratingToSize(""), 0);
  assert.equal(sizeToRating(10), "B");
});

test("dice pool: positive modifiers add skill dice", () => {
  assert.deepEqual(buildPool({ attribute: 3, skill: 2, gear: 1, modifier: 2 }), { attribute: 3, skill: 4, gear: 1, removed: 0 });
});

test("dice pool: negative modifiers take skill, then gear, then attribute", () => {
  assert.deepEqual(buildPool({ attribute: 3, skill: 1, gear: 1, modifier: -3 }), { attribute: 2, skill: 0, gear: 0, removed: 3 });
  assert.deepEqual(buildPool({ attribute: 1, skill: 0, gear: 0, modifier: -3 }), { attribute: 0, skill: 0, gear: 0, removed: 1 });
});

test("step dice: step up the lower die first, cap at two D12", () => {
  assert.deepEqual(sizes(buildStepDice({ attribute: 8, skill: 6, modifier: 1 })), [8, 8]);
  assert.deepEqual(sizes(buildStepDice({ attribute: 8, skill: 6, modifier: 2 })), [10, 8]);
  const capped = buildStepDice({ attribute: 12, skill: 10, modifier: 3 });
  assert.deepEqual(sizes(capped), [12, 12]);
  assert.equal(capped.capped, true);
});

test("step dice: step down the higher die, then drop a die, never below one D6", () => {
  assert.deepEqual(sizes(buildStepDice({ attribute: 10, skill: 6, modifier: -1 })), [8, 6]);
  assert.deepEqual(sizes(buildStepDice({ attribute: 6, skill: 6, modifier: -1 })), [6]);
  const floor = buildStepDice({ attribute: 6, skill: 6, modifier: -4 });
  assert.deepEqual(sizes(floor), [6]);
  assert.equal(floor.capped, true);
});

test("step dice: no skill, a step up adds a D6", () => {
  assert.deepEqual(sizes(buildStepDice({ attribute: 8, skill: 0, modifier: 1 })), [8, 6]);
  assert.deepEqual(sizes(buildStepDice({ attribute: 8, skill: 0, modifier: 2 })), [8, 8]);
});

test("step dice: advantage adds a copy of the lower die, disadvantage drops it", () => {
  assert.deepEqual(sizes(buildStepDice({ attribute: 10, skill: 6, advantage: 1 })), [10, 6, 6]);
  assert.deepEqual(sizes(buildStepDice({ attribute: 10, skill: 6, advantage: -1 })), [10]);
});

test("summarise counts successes and banes by source", () => {
  const dice = [
    { source: "attribute", size: 6, result: 6 }, { source: "attribute", size: 6, result: 1 },
    { source: "skill", size: 6, result: 1 }, { source: "gear", size: 6, result: 1 },
    { source: "stress", size: 6, result: 1 }, { source: "artifact", size: 12, result: 11 }
  ];
  const s = summarise(dice);
  assert.equal(s.successes, 3);
  assert.equal(s.totalBanes, 1, "only attribute banes by default");
  assert.equal(summarise(dice, { baneSources: ["attribute", "skill"] }).totalBanes, 2);
  assert.equal(s.banes.gear, 1);
  assert.equal(s.panic, true, "a bane on a stress die triggers panic");
});

test("ammo dice do not count towards hitting", () => {
  const dice = [{ source: "attribute", size: 6, result: 3 }, { source: "ammo", size: 6, result: 6 }];
  assert.equal(summarise(dice).successes, 0);
  assert.equal(ammoSuccesses(dice), 1);
});

test("push re-rolls everything but banes and (by default) successes", () => {
  const dice = [{ result: 1 }, { result: 6 }, { result: 3 }, { result: 10 }];
  assert.deepEqual(pushMask(dice), [false, false, true, false]);
  assert.deepEqual(pushMask(dice, { rerollSuccesses: true }), [false, true, true, true]);
});

test("damage, opposed rolls, supply, spells, XP", () => {
  assert.equal(attackDamage(2, 0), 0);
  assert.equal(attackDamage(2, 1), 2);
  assert.equal(attackDamage(2, 3), 4);
  assert.deepEqual(opposed(3, 1), { net: 2, win: true, tie: false });
  assert.equal(opposed(1, 1).tie, true);
  assert.equal(supplyAfter(4, [1, 1, 3, 6]), 2);
  assert.equal(spellDice(3, 1, 3, true), 1);
  assert.equal(spellDice(3, 1, 3, false), 3);
  assert.equal(skillCost([5, 10, 15, 20, 25], 3), 15);
});

test("formulas: SRD Health and Resolve", () => {
  assert.equal(evaluateInt("ceil((strength + agility) / 2) + 1", { strength: 4, agility: 3 }), 5);
  assert.equal(evaluateInt("ceil((strength + agility) / 4)", { strength: 8, agility: 10 }), 5);
  assert.equal(evaluate("max(1, wits - 2) * 2", { wits: 2 }), 2);
  assert.equal(evaluate("-2 + 3 * (1 + 1)"), 4);
  assert.equal(evaluateInt("unknown + 2"), 2, "unknown names are 0");
  assert.equal(evaluateInt("2 +", {}, -1), -1, "broken formula falls back");
  assert.ok(formulaError("ceil(("));
  assert.equal(formulaError("strength + agility", ["strength", "agility"]), "");
});
