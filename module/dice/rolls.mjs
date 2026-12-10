/**
 * Every Year Zero Engine roll goes through here: skill and attribute rolls, pushes and their
 * costs, armor, supply, spells, panic and table rolls. The maths lives in helpers/dice-math.mjs.
 */
import { SYSTEM_ID, TEMPLATES } from "../config.mjs";
import {
  buildPool, buildStepDice, summarise, pushMask, successesFor, isBane, attackDamage,
  ammoSuccesses, supplyAfter, spellDice
} from "../helpers/dice-math.mjs";
import { getHack, term, gmPool, setGmPool } from "../helpers/hack.mjs";

const { renderTemplate } = foundry.applications.handlebars;

export class YZERoll extends Roll {}

/* -------------------------------------------- */
/*  Dice helpers                                */
/* -------------------------------------------- */

/** Roll a list of {source,size} dice as one Foundry Roll (so Dice So Nice shows them all). */
async function rollDice(dice) {
  if (!dice.length) return { roll: null, dice: [] };
  const groups = [];
  for (const d of dice) {
    const g = groups.find(x => x.source === d.source && x.size === d.size);
    if (g) g.n++;
    else groups.push({ source: d.source, size: d.size, n: 1 });
  }
  const formula = groups.map(g => `${g.n}d${g.size}[${g.source}]`).join(" + ");
  const roll = await new YZERoll(formula).evaluate();
  const out = [];
  roll.dice.forEach((term, i) => {
    const g = groups[i];
    for (const r of term.results) out.push({ source: g.source, size: g.size, result: r.result });
  });
  return { roll, dice: out };
}

/** Roll a table formula, with "1d66" read as tens and units. */
export async function rollFormula(formula) {
  const f = String(formula || "1d6").trim().toLowerCase();
  const isD66 = /^1?d66$/.test(f);
  const roll = await new YZERoll(isD66 ? "1d6 * 10 + 1d6" : f).evaluate();
  return roll;
}

export function findRow(rows, total) {
  return rows.find(r => total >= r.min && total <= r.max) ?? null;
}

/** Roll on a list of {min,max,name,description} rows and post the result. */
export async function rollOnTable({ title, formula, rows, actor = null, bonus = 0, flags = {} }) {
  const roll = await rollFormula(bonus ? `${formula} + ${bonus}` : formula);
  const row = findRow(rows, roll.total);
  await postCard({
    title,
    subtitle: `${formula}${bonus ? ` + ${bonus}` : ""}`,
    total: roll.total,
    outcome: "info",
    outcomeLabel: row?.name ?? "—",
    lines: [row?.description, row?.effect].filter(Boolean)
  }, { actor, roll, flags: { type: "table", ...flags } });
  return { roll, row };
}

/* -------------------------------------------- */
/*  Chat output                                 */
/* -------------------------------------------- */

export async function postCard(card, { actor = null, roll = null, flags = {}, whisper = null } = {}) {
  const content = await renderTemplate(`${TEMPLATES}/chat/card.hbs`, card);
  const data = { content, speaker: ChatMessage.getSpeaker({ actor }), flags: { [SYSTEM_ID]: flags } };
  if (roll) data.rolls = [roll];
  if (whisper) data.whisper = whisper;
  try {
    ChatMessage.applyMode(data);
  } catch {
    // Roll mode API differs: post publicly rather than fail.
  }
  return ChatMessage.create(data);
}

/** Show extra dice (a push) with Dice So Nice, if it's installed. */
async function showDice(roll) {
  if (roll && game.dice3d) await game.dice3d.showForRoll(roll, game.user, true);
}

/* -------------------------------------------- */
/*  Skill rolls                                 */
/* -------------------------------------------- */

/**
 * Build the dice for a skill or attribute roll.
 * @param {object} ctx
 * @param {Actor} ctx.actor
 * @param {string} ctx.attributeKey
 * @param {string} [ctx.skillKey]
 * @param {number} [ctx.modifier]   Total +/- modifier (difficulty, conditions, specialties...)
 * @param {number} [ctx.gearBonus]  Gear dice (pool) or steps (step dice)
 * @param {number[]} [ctx.artifact] Artifact die sizes
 * @param {number} [ctx.stressDice]
 * @param {number} [ctx.ammoDice]
 * @param {number} [ctx.advantage]  +1 / -1 (step dice advantage variant)
 */
export function buildDice(ctx) {
  const hack = getHack();
  const { actor, attributeKey, skillKey = "", modifier = 0, gearBonus = 0, artifact = [], stressDice = 0, ammoDice = 0, advantage = 0 } = ctx;
  const attr = actor.system.attributes?.[attributeKey]?.value ?? 0;
  const skill = skillKey ? (actor.system.skills?.[skillKey]?.value ?? 0) : 0;
  const dice = [];
  let capped = false;
  if (hack.isStep) {
    const built = buildStepDice({ attribute: attr, skill, modifier: modifier + gearBonus, advantage });
    dice.push(...built.dice);
    capped = built.capped;
  } else {
    const pool = buildPool({ attribute: attr, skill, gear: gearBonus, modifier });
    for (let i = 0; i < pool.attribute; i++) dice.push({ source: "attribute", size: 6 });
    for (let i = 0; i < pool.skill; i++) dice.push({ source: "skill", size: 6 });
    for (let i = 0; i < pool.gear; i++) dice.push({ source: "gear", size: 6 });
  }
  for (const size of artifact) if (size) dice.push({ source: "artifact", size });
  for (let i = 0; i < stressDice; i++) dice.push({ source: "stress", size: 6 });
  for (let i = 0; i < ammoDice; i++) dice.push({ source: "ammo", size: 6 });
  return { dice, capped };
}

/**
 * Roll a skill (or a bare attribute). Posts a card that can be pushed.
 * @param {object} ctx  See buildDice, plus label, weaponId, gearIds, autoSuccess, pride,
 *                      spend {key, n}, passive, stressCheck {potential}, targetUuid
 */
export async function rollSkill(ctx) {
  const hack = getHack();
  const actor = ctx.actor;
  const built = buildDice(ctx);
  const { roll, dice } = await rollDice(built.dice);
  const attr = hack.attributeMap[ctx.attributeKey];
  const pushes = actor.pushesAllowed?.(ctx.attributeKey) ?? hack.push.maxPushes;
  const flags = {
    type: "skill",
    actorUuid: actor.uuid,
    label: ctx.label,
    attributeKey: ctx.attributeKey,
    skillKey: ctx.skillKey ?? "",
    modifier: ctx.modifier ?? 0,
    weaponId: ctx.weaponId ?? "",
    gearIds: ctx.gearIds ?? [],
    autoSuccess: ctx.autoSuccess ?? 0,
    capped: built.capped,
    dice,
    pushed: 0,
    maxPushes: hack.push.enabled && !ctx.passive && !ctx.noPush ? pushes : 0,
    category: attr?.category ?? "physical",
    stressCheck: ctx.stressCheck ?? null,
    targetUuid: ctx.targetUuid ?? "",
    applied: {}
  };
  const message = await postCard(await skillCard(flags), { actor, roll, flags });
  await afterRoll(message, flags, actor, { initial: true });
  return message;
}

/** Card data for a skill roll from its flags. */
export async function skillCard(flags) {
  const hack = getHack();
  const actor = flags.actorUuid ? await fromUuid(flags.actorUuid) : null;
  const sum = summarise(flags.dice, { baneSources: hack.push.baneSources });
  const successes = sum.successes + (flags.autoSuccess ?? 0);
  const weapon = flags.weaponId ? actor?.items.get(flags.weaponId) : null;
  const lines = [];
  const buttons = [];
  if (flags.capped) lines.push(game.i18n.localize("YZE.Roll.Capped"));
  if (flags.autoSuccess) lines.push(game.i18n.format("YZE.Roll.AutoSuccesses", { n: flags.autoSuccess }));
  if (flags.pushed) lines.push(game.i18n.format("YZE.Roll.PushedLine", { n: flags.pushed }));
  for (const note of flags.notes ?? []) lines.push(note);

  if (weapon && successes > 0) {
    let damage = attackDamage(weapon.system.damage, successes);
    const ammo = ammoSuccesses(flags.dice);
    if (ammo) lines.push(game.i18n.format("YZE.Roll.AmmoSuccesses", { n: ammo }));
    lines.push(game.i18n.format("YZE.Roll.Damage", { n: damage }));
    buttons.push({ action: "applyDamage", label: game.i18n.format("YZE.Roll.ApplyDamage", { n: damage }), icon: "fa-solid fa-burst", data: { amount: damage, crit: weapon.system.critThreshold, successes } });
  }
  if (flags.stressCheck) {
    const left = Math.max(0, flags.stressCheck.potential - successes);
    lines.push(game.i18n.format("YZE.Stress.Remaining", { n: left }));
    if (left) buttons.push({ action: "applyStress", label: game.i18n.format("YZE.Stress.Apply", { n: left }), icon: "fa-solid fa-brain", data: { amount: left } });
  }
  const canPush = flags.pushed < flags.maxPushes && !flags.rerolled;
  if (canPush) buttons.unshift({ action: "push", label: `${term("push")}${flags.pushed ? ` (${flags.pushed + 1})` : ""}`, icon: "fa-solid fa-hand-fist" });
  for (const el of hack.elementsFor("character").filter(e => e.spend === "reroll")) {
    if (!flags.rerolled) buttons.push({ action: "spendReroll", label: game.i18n.format("YZE.Roll.SpendReroll", { name: el.label }), icon: "fa-solid fa-clover", data: { element: el.key } });
  }
  return {
    title: flags.label,
    subtitle: actor?.name ?? "",
    dice: flags.dice.map(d => ({ ...d, success: d.source !== "ammo" && successesFor(d.result) > 0, double: successesFor(d.result) > 1, bane: isBane(d.result) })),
    total: successes,
    outcome: successes > 0 ? "success" : "failure",
    outcomeLabel: successes > 0
      ? game.i18n.format(successes > 1 ? "YZE.Roll.Successes" : "YZE.Roll.Success", { n: successes })
      : game.i18n.localize("YZE.Roll.Failure"),
    banes: Object.entries(sum.banes).map(([source, n]) => ({ source, n, label: game.i18n.localize(`YZE.Dice.${source}`) })),
    lines,
    buttons
  };
}

/** Panic, skill marks and usage points after a roll or push. */
async function afterRoll(message, flags, actor, { initial = false } = {}) {
  const hack = getHack();
  const sum = summarise(flags.dice, { baneSources: hack.push.baneSources });
  const successes = sum.successes + (flags.autoSuccess ?? 0);
  if (sum.panic && hack.push.cost === "stressDice") {
    const stress = actor.elementValue(hack.push.stressElement);
    await rollOnTable({ title: game.i18n.localize("YZE.Roll.Panic"), formula: hack.push.panic.formula, rows: hack.push.panic.rows, actor, bonus: stress, flags: { type: "panic" } });
  }
  if (!flags.skillKey || flags.stressCheck || !actor.isOwner || actor.type !== "character") return;
  const skill = actor.system.skills?.[flags.skillKey];
  if (!skill) return;
  const adv = hack.advancement;
  if (adv.mode === "usage") {
    const want = successes > 0 ? adv.usageSuccess : adv.usageFailure;
    const had = flags.applied?.usage ?? 0;
    if (want !== had) {
      await actor.update({ [`system.skills.${flags.skillKey}.usage`]: Math.max(0, skill.usage + want - had) });
      flags.applied.usage = want;
      await message.setFlag(SYSTEM_ID, "applied", flags.applied);
    }
  } else if (adv.markOnSuccess && successes > 0 && !skill.marked) {
    await actor.update({ [`system.skills.${flags.skillKey}.marked`]: true });
  }
}

/* -------------------------------------------- */
/*  Pushing                                     */
/* -------------------------------------------- */

export async function pushRoll(message) {
  const hack = getHack();
  const flags = foundry.utils.deepClone(message.flags[SYSTEM_ID]);
  const actor = await fromUuid(flags.actorUuid);
  if (!actor?.isOwner) return ui.notifications.warn(game.i18n.localize("YZE.Roll.NotYours"));
  if (flags.pushed >= flags.maxPushes) return ui.notifications.warn(game.i18n.localize("YZE.Roll.NoPushes"));
  const notes = flags.notes ?? [];

  // Stress dice: gain a stress point first, and the re-roll includes the new stress die.
  if (hack.push.cost === "stressDice" && hack.element(hack.push.stressElement)) {
    await actor.addElement(hack.push.stressElement, 1);
    flags.dice.push({ source: "stress", size: 6, result: 0 });
    notes.push(game.i18n.localize("YZE.Push.StressGained"));
  }
  const mask = pushMask(flags.dice, { rerollSuccesses: hack.push.rerollSuccesses }).map((m, i) => m || flags.dice[i].result === 0);
  const toRoll = flags.dice.filter((d, i) => mask[i]).map(d => ({ source: d.source, size: d.size }));
  const { roll, dice: rolled } = await rollDice(toRoll);
  await showDice(roll);
  let j = 0;
  flags.dice = flags.dice.map((d, i) => (mask[i] ? { ...d, result: rolled[j++].result, pushed: true } : d));
  flags.pushed += 1;

  await applyPushCost(actor, flags, notes);
  flags.notes = notes;
  const card = await skillCard(flags);
  const content = await renderTemplate(`${TEMPLATES}/chat/card.hbs`, card);
  await message.update({ content, [`flags.${SYSTEM_ID}`]: flags });
  await afterRoll(message, flags, actor);
}

/** The hack's cost of pushing, applied after the push is rolled (SRD p 9). */
async function applyPushCost(actor, flags, notes) {
  const hack = getHack();
  const sum = summarise(flags.dice, { baneSources: hack.push.baneSources });
  const banes = sum.totalBanes;
  const attributeBanes = sum.banes.attribute ?? 0;
  const successes = sum.successes + (flags.autoSuccess ?? 0);

  switch (hack.push.cost) {
    case "damageStress": {
      if (!banes) break;
      const track = hack.trackFor(flags.category);
      if (track) {
        await actor.applyHarm({ amount: banes, track: track.key, fromPush: true });
        notes.push(game.i18n.format("YZE.Push.TrackDamage", { n: banes, track: track.label }));
      }
      break;
    }
    case "attributeDamage": {
      if (!attributeBanes) break;
      const cur = actor.system.attributes[flags.attributeKey]?.value ?? 0;
      await actor.update({ [`system.attributes.${flags.attributeKey}.value`]: Math.max(0, cur - attributeBanes) });
      notes.push(game.i18n.format("YZE.Push.AttributeDamage", { n: attributeBanes, attribute: hack.attributeMap[flags.attributeKey]?.label ?? flags.attributeKey }));
      break;
    }
    case "conditions": {
      const picked = await actor.gainCondition?.(flags.category);
      if (picked) notes.push(game.i18n.format("YZE.Push.Condition", { name: picked }));
      break;
    }
    case "doom": {
      const key = hack.push.doomElement;
      if (hack.element(key)) {
        await setGmPool(key, gmPool(key) + 1);
        notes.push(game.i18n.format("YZE.Push.Doom", { name: hack.element(key).label }));
      }
      break;
    }
  }

  // Willpower Points from banes on attribute dice (magic games).
  if (hack.push.willpower && attributeBanes && hack.element(hack.magic.wpElement)) {
    await actor.addElement(hack.magic.wpElement, attributeBanes);
    notes.push(game.i18n.format("YZE.Push.Willpower", { n: attributeBanes, name: hack.element(hack.magic.wpElement).label }));
  }

  // Gear banes wear gear down: gear bonus (dice pool) or reliability (step dice).
  const gearBanes = sum.banes.gear ?? 0;
  const gearIds = [flags.weaponId, ...(flags.gearIds ?? [])].filter(Boolean);
  if (hack.push.gearDamage && gearIds.length && (gearBanes || (hack.isStep && banes))) {
    const item = actor.items.get(gearIds[0]);
    if (item) {
      const n = hack.isStep ? banes : gearBanes;
      if (hack.modules.reliability && item.system.reliability?.max) {
        await item.update({ "system.reliability.value": Math.max(0, item.system.reliability.value - n) });
      } else if (item.system.bonus) {
        await item.update({ "system.bonus": Math.max(0, item.system.bonus - n) });
      }
      notes.push(game.i18n.format("YZE.Push.GearDamage", { n, name: item.name }));
    }
  }

  // Elements that grow when you push (e.g. Style when a push fails).
  for (const el of hack.elementsFor("character")) {
    const gain = el.gainOnPush === "always" ? 1 : el.gainOnPush === "fail" ? (successes ? 0 : 1) : el.gainOnPush === "bane" ? banes : 0;
    if (gain) {
      await actor.addElement(el.key, gain);
      notes.push(game.i18n.format("YZE.Push.ElementGain", { n: gain, name: el.label }));
    }
  }
  for (const el of hack.elementsFor("gm").filter(e => e.gainOnPush !== "none")) {
    const gain = el.gainOnPush === "always" ? 1 : el.gainOnPush === "fail" ? (successes ? 0 : 1) : banes;
    if (gain) await setGmPool(el.key, gmPool(el.key) + gain);
  }
}

/** Spend an element (Luck) for a complete re-roll of every die. */
export async function rerollWithElement(message, key) {
  const hack = getHack();
  const flags = foundry.utils.deepClone(message.flags[SYSTEM_ID]);
  const actor = await fromUuid(flags.actorUuid);
  const el = hack.element(key);
  if (!actor?.isOwner || !el) return;
  if (actor.elementValue(key) <= 0) return ui.notifications.warn(game.i18n.format("YZE.Element.Empty", { name: el.label }));
  await actor.addElement(key, -1);
  const { roll, dice } = await rollDice(flags.dice.map(d => ({ source: d.source, size: d.size })));
  await showDice(roll);
  flags.dice = dice;
  flags.rerolled = true;
  (flags.notes ??= []).push(game.i18n.format("YZE.Roll.RerolledWith", { name: el.label }));
  const content = await renderTemplate(`${TEMPLATES}/chat/card.hbs`, await skillCard(flags));
  await message.update({ content, [`flags.${SYSTEM_ID}`]: flags });
  await afterRoll(message, flags, actor);
}

/* -------------------------------------------- */
/*  Other rolls                                 */
/* -------------------------------------------- */

/** A plain pool of D6s (Luck checks, Financial Level, supply). Successes on 6s. */
export async function rollD6Pool({ actor = null, n, label, flags = {} }) {
  const { roll, dice } = await rollDice(Array.from({ length: Math.max(0, n) }, () => ({ source: "attribute", size: 6 })));
  const sum = summarise(dice);
  await postCard({
    title: label,
    subtitle: actor?.name ?? "",
    dice: dice.map(d => ({ ...d, success: d.result === 6, bane: d.result === 1 })),
    total: sum.successes,
    outcome: sum.successes ? "success" : "failure",
    outcomeLabel: sum.successes ? game.i18n.format("YZE.Roll.Successes", { n: sum.successes }) : game.i18n.localize("YZE.Roll.Failure")
  }, { actor, roll, flags: { type: "pool", ...flags } });
  return { dice, successes: sum.successes };
}

/** Supply roll (SRD p 7): roll the Supply rating (max 6) in D6s; each 1 reduces it by one. */
export async function rollSupply({ actor, label, rating, apply }) {
  const { roll, dice } = await rollDice(Array.from({ length: Math.min(6, rating) }, () => ({ source: "attribute", size: 6 })));
  const after = supplyAfter(rating, dice.map(d => d.result));
  await apply(after);
  await postCard({
    title: game.i18n.format("YZE.Supply.Roll", { name: label }),
    subtitle: actor?.name ?? "",
    dice: dice.map(d => ({ ...d, bane: d.result === 1 })),
    outcome: after < rating ? "failure" : "success",
    outcomeLabel: after <= 0 ? game.i18n.localize("YZE.Supply.Out") : game.i18n.format("YZE.Supply.Now", { n: after })
  }, { actor, roll, flags: { type: "supply" } });
  return after;
}

/** Armor or cover roll against incoming damage (SRD p 20). Returns damage that gets through. */
export async function rollArmor({ actor, armor, damage }) {
  const hack = getHack();
  const rating = armor.system.rating;
  if (!rating || damage <= 0) return damage;
  const spec = hack.isStep
    ? [{ source: "attribute", size: rating }, { source: "attribute", size: rating }]
    : Array.from({ length: rating }, () => ({ source: "attribute", size: 6 }));
  const { roll, dice } = await rollDice(spec);
  const sum = summarise(dice);
  const through = Math.max(0, damage - sum.successes);
  const lines = [game.i18n.format("YZE.Armor.Stopped", { n: Math.min(damage, sum.successes), left: through })];
  const banes = dice.filter(d => d.result === 1).length;
  if (through > 0 && banes) {
    await armor.update({ "system.rating": Math.max(0, hack.isStep ? stepDown(rating, banes) : rating - banes) });
    lines.push(game.i18n.format("YZE.Armor.Degraded", { n: banes }));
  }
  await postCard({
    title: armor.name,
    subtitle: actor.name,
    dice: dice.map(d => ({ ...d, success: successesFor(d.result) > 0, double: successesFor(d.result) > 1, bane: isBane(d.result) })),
    total: sum.successes,
    outcome: through ? "failure" : "success",
    outcomeLabel: game.i18n.format("YZE.Armor.Through", { n: through }),
    lines
  }, { actor, roll, flags: { type: "armor" } });
  return through;
}

function stepDown(size, n) {
  const sizes = [0, 6, 8, 10, 12];
  return sizes[Math.max(0, sizes.indexOf(size) - n)];
}

/**
 * Cast a spell (SRD p 30): roll D6s equal to Willpower spent (fewer with safe casting).
 * Sixes overcharge the power level; ones cause a magic mishap. Cannot fail, cannot be pushed.
 */
export async function castSpell({ actor, spell, wp, casterRank, safe = false }) {
  const hack = getHack();
  const wpKey = hack.magic.wpElement;
  if (actor.elementValue(wpKey) < wp) return ui.notifications.warn(game.i18n.format("YZE.Element.NotEnough", { name: hack.element(wpKey)?.label ?? "WP" }));
  await actor.addElement(wpKey, -wp);
  const chance = spell.system.rank > casterRank;
  const n = spellDice(wp, spell.system.rank, casterRank, safe && hack.magic.safeCasting);
  const { roll, dice } = await rollDice(Array.from({ length: n }, () => ({ source: "attribute", size: 6 })));
  const sum = summarise(dice);
  const power = wp + sum.successes;
  const mishap = chance || (sum.banes.attribute ?? 0) > 0;
  const lines = [game.i18n.format("YZE.Magic.PowerLevel", { n: power })];
  if (chance) lines.push(game.i18n.localize("YZE.Magic.ChanceCast"));
  await postCard({
    title: spell.name,
    subtitle: actor.name,
    dice: dice.map(d => ({ ...d, success: d.result === 6, bane: d.result === 1 })),
    total: power,
    outcome: mishap ? "failure" : "success",
    outcomeLabel: mishap ? game.i18n.localize("YZE.Magic.Mishap") : game.i18n.localize("YZE.Magic.Cast"),
    lines: [...lines, spell.system.description].filter(Boolean)
  }, { actor, roll, flags: { type: "spell" } });
  if (mishap) await rollOnTable({ title: game.i18n.localize("YZE.Magic.Mishap"), formula: hack.magic.mishaps.formula, rows: hack.magic.mishaps.rows, actor, flags: { type: "mishap" } });
}

/** Roll a critical injury on the hack's table and add it to the actor. */
export async function rollCritical(actor, kind = "physical") {
  const hack = getHack();
  const tableData = hack.harm.crits[kind];
  if (!tableData?.rows.length) return null;
  const { row } = await rollOnTable({
    title: game.i18n.localize(`YZE.Crit.${kind}`),
    formula: tableData.formula,
    rows: tableData.rows.map(r => ({ ...r, description: [r.effect, r.lethal ? `${game.i18n.localize("YZE.Crit.Lethal")}: ${r.lethal}${r.timeLimit ? ` (${r.timeLimit})` : ""}` : "", r.healing ? `${game.i18n.localize("YZE.Crit.Healing")}: ${r.healing}` : ""].filter(Boolean).join(" · ") })),
    actor,
    flags: { type: "crit" }
  });
  if (row && actor) await actor.addInjury(row, kind);
  return row;
}
