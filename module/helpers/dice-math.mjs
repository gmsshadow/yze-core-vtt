/**
 * Pure Year Zero Engine dice maths (SRD ch. 3). No Foundry globals, so it is unit tested in Node.
 *
 * Dice pool version: count D6s from attribute, skill and gear; a 6 is a success, a 1 is a bane.
 * Step dice version: two base dice (attribute + skill), D6 to D12; 6+ is a success, 10+ is two.
 */

/** Step dice ratings, lowest first. Index = step. */
export const RATINGS = ["D", "C", "B", "A"];
export const DIE_SIZES = [6, 8, 10, 12];

/** "A" -> 12, "D" -> 6, "" -> 0 (no skill). Numbers pass through. */
export function ratingToSize(rating) {
  if (typeof rating === "number") return rating;
  const i = RATINGS.indexOf(String(rating ?? "").toUpperCase());
  return i < 0 ? 0 : DIE_SIZES[i];
}

/** 12 -> "A", 6 -> "D", 0 -> "". */
export function sizeToRating(size) {
  const i = DIE_SIZES.indexOf(Number(size));
  return i < 0 ? "" : RATINGS[i];
}

/** Successes a single die result is worth. 6-9 is one, 10+ is two (D10/D12 and artifact dice). */
export function successesFor(result) {
  if (result >= 10) return 2;
  if (result >= 6) return 1;
  return 0;
}

export const isBane = result => result === 1;

/* -------------------------------------------- */
/*  Dice pool                                   */
/* -------------------------------------------- */

/**
 * Apply a +/- modifier to a dice pool. Positive modifiers add skill dice. Negative modifiers remove
 * skill dice first, then gear, then attribute dice (SRD p 10).
 * @returns {{attribute:number, skill:number, gear:number, removed:number}}
 */
export function buildPool({ attribute = 0, skill = 0, gear = 0, modifier = 0 } = {}) {
  let a = Math.max(0, attribute), s = Math.max(0, skill), g = Math.max(0, gear);
  if (modifier > 0) s += modifier;
  let left = Math.max(0, -modifier);
  for (const key of ["s", "g", "a"]) {
    const have = key === "s" ? s : key === "g" ? g : a;
    const take = Math.min(have, left);
    left -= take;
    if (key === "s") s -= take; else if (key === "g") g -= take; else a -= take;
  }
  return { attribute: a, skill: s, gear: g, removed: Math.max(0, -modifier) - left };
}

/* -------------------------------------------- */
/*  Step dice                                   */
/* -------------------------------------------- */

const up = size => DIE_SIZES[Math.min(3, DIE_SIZES.indexOf(size) + 1)];
const down = size => DIE_SIZES[Math.max(0, DIE_SIZES.indexOf(size) - 1)];

/**
 * Build the base dice for a step dice roll (SRD p 10).
 * Step up the lower die first and down the higher die first. Never above two D12s; stepping down
 * past two D6s removes a die; never below one D6. With no skill, a step up adds a D6.
 * @param {object} p
 * @param {number} p.attribute  Attribute die size (6-12)
 * @param {number} [p.skill]    Skill die size, 0 for none
 * @param {number} [p.modifier]
 * @param {number} [p.advantage]  +1 advantage, -1 disadvantage, 0 none (advantage variant)
 * @returns {{dice:{source:string,size:number}[], capped:boolean}}
 */
export function buildStepDice({ attribute = 8, skill = 0, modifier = 0, advantage = 0 } = {}) {
  const dice = [{ source: "attribute", size: ratingToSize(attribute) || 6 }];
  const s = ratingToSize(skill);
  if (s) dice.push({ source: "skill", size: s });
  let capped = false;
  for (let i = 0; i < Math.abs(modifier); i++) {
    if (modifier > 0) {
      if (dice.length < 2) { dice.push({ source: "skill", size: 6 }); continue; }
      const low = dice[0].size <= dice[1].size ? dice[0] : dice[1];
      if (low.size >= 12) { capped = true; break; }
      low.size = up(low.size);
    } else {
      if (dice.length === 2) {
        const high = dice[0].size >= dice[1].size ? dice[0] : dice[1];
        if (high.size > 6) high.size = down(high.size);
        else dice.splice(dice.findIndex(d => d.source === "skill") >= 0 ? dice.findIndex(d => d.source === "skill") : 1, 1);
      } else if (dice[0].size > 6) dice[0].size = down(dice[0].size);
      else { capped = true; break; }
    }
  }
  if (advantage > 0) {
    const low = Math.min(...dice.map(d => d.size));
    dice.push({ source: "advantage", size: low });
  } else if (advantage < 0 && dice.length > 1) {
    const lowIndex = dice[0].size <= dice[1].size ? 0 : 1;
    dice.splice(lowIndex, 1);
  }
  return { dice, capped };
}

/* -------------------------------------------- */
/*  Results and pushing                         */
/* -------------------------------------------- */

/**
 * Summarise a set of rolled dice.
 * @param {{source:string,size:number,result:number}[]} dice
 * @param {object} [opts]
 * @param {string[]} [opts.baneSources] Which sources count for push-cost banes. Default attribute.
 * @returns {{successes:number, banes:object, totalBanes:number, panic:boolean}}
 */
export function summarise(dice, { baneSources = ["attribute"] } = {}) {
  let successes = 0;
  const banes = {};
  for (const d of dice) {
    if (d.source === "ammo") continue;
    successes += successesFor(d.result);
  }
  for (const d of dice) if (isBane(d.result)) banes[d.source] = (banes[d.source] ?? 0) + 1;
  const totalBanes = baneSources.reduce((n, s) => n + (banes[s] ?? 0), 0);
  return { successes, banes, totalBanes, panic: (banes.stress ?? 0) > 0 };
}

/** Successes on ammo dice only (they only count once the attack hits). */
export function ammoSuccesses(dice) {
  return dice.filter(d => d.source === "ammo").reduce((n, d) => n + successesFor(d.result), 0);
}

/**
 * Which dice are re-rolled by a push: every die that is not a bane, and (by default) not already
 * a success. Stress dice and ammo dice are re-rolled the same way.
 */
export function pushMask(dice, { rerollSuccesses = false } = {}) {
  return dice.map(d => !isBane(d.result) && (rerollSuccesses || successesFor(d.result) === 0));
}

/** Opposed roll: each of the defender's successes cancels one of the attacker's. */
export function opposed(attacker, defender) {
  const net = attacker - defender;
  return { net: Math.max(0, net), win: net > 0, tie: net === 0 };
}

/** Damage from an attack: base damage plus one per success beyond the first (SRD p 20). */
export function attackDamage(base, successes) {
  return successes > 0 ? base + successes - 1 : 0;
}

/** Supply roll: roll min(rating, 6) D6; each 1 reduces the rating by one. */
export function supplyAfter(rating, results) {
  return Math.max(0, rating - results.filter(r => r === 1).length);
}

/** Spellcasting dice after safe casting: one fewer die per rank below the caster's rank. */
export function spellDice(wp, spellRank, casterRank, safe = false) {
  if (!safe) return wp;
  return Math.max(0, wp - Math.max(0, casterRank - spellRank));
}

/** XP cost to raise a skill to `target` (1-based level, or step index for step dice). */
export function skillCost(costs, target) {
  return costs[Math.max(0, target - 1)] ?? costs.at(-1) ?? 0;
}

/** Read a D66 result from two D6 results. */
export const d66 = (tens, units) => tens * 10 + units;
