/**
 * Generate world content from a Hack: specialty Items, example weapons, RollTables for critical
 * injuries, panic and magic mishaps, and a rules-reference Journal. Re-running updates what it
 * made before (matched by flags) instead of duplicating it.
 */
import { SYSTEM_ID } from "../config.mjs";
import { SRD_WEAPONS, SRD_STRESS_FACTORS } from "../data/srd.mjs";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function folderFor(type, name) {
  return game.folders.find(f => f.type === type && f.name === name) ?? Folder.create({ type, name, color: "#b3261e" });
}

/** Create or update a world document tagged with (hackUuid, key). */
async function upsert(cls, collection, hack, key, data) {
  const existing = collection.find(d => d.getFlag(SYSTEM_ID, "hack") === hack.uuid && d.getFlag(SYSTEM_ID, "key") === key);
  data.flags = foundry.utils.mergeObject(data.flags ?? {}, { [SYSTEM_ID]: { hack: hack.uuid, key } });
  if (existing) {
    if (cls === RollTable) {
      await existing.deleteEmbeddedDocuments("TableResult", existing.results.map(r => r.id));
      const { results, ...rest } = data;
      await existing.update(rest);
      await existing.createEmbeddedDocuments("TableResult", results);
      return existing;
    }
    await existing.update(data);
    return existing;
  }
  return cls.create(data);
}

function tableData(name, formula, rows, folder, textFor) {
  const isD66 = /^1?d66$/i.test(formula.replace(/\s/g, ""));
  return {
    name,
    folder: folder?.id,
    formula: isD66 ? "1d6 * 10 + 1d6" : formula,
    replacement: true,
    displayRoll: true,
    results: rows.map(r => ({
      type: "text",
      name: r.name,
      description: textFor(r),
      range: [r.min, r.max],
      weight: Math.max(1, r.max - r.min + 1)
    }))
  };
}

export async function generateHackContent(item) {
  const hack = item.system;
  const name = item.name;
  const made = [];

  // Specialties as Items, so they can be dragged onto sheets.
  if (hack.modules.specialties) {
    const folder = await folderFor("Item", `${name}: ${hack.identity.terms.specialties}`);
    for (const s of hack.specialties.list.filter(x => x.name)) {
      made.push(await upsert(Item, game.items, item, `specialty:${s.name}`, {
        name: s.name, type: "specialty", folder: folder.id,
        system: { archetype: s.archetype, extraPush: s.extraPush, track: s.track, trackBonus: s.trackBonus, description: `<p>${esc(s.description)}</p>` }
      }));
    }
  }

  // The SRD's example weapons.
  if (hack.gear.srdWeapons) {
    const folder = await folderFor("Item", `${name}: ${game.i18n.localize("YZE.Weapons")}`);
    const skills = new Set(hack.skills.map(s => s.key));
    for (const w of SRD_WEAPONS) {
      made.push(await upsert(Item, game.items, item, `weapon:${w.name}`, {
        name: w.name, type: "weapon", folder: folder.id,
        system: { grip: w.grip, bonus: w.bonus, bonusMax: w.bonus, damage: w.damage, range: w.range, weight: w.weight, skill: skills.has(w.skill) ? w.skill : "" }
      }));
    }
  }

  const tFolder = await folderFor("RollTable", name);
  if (hack.modules.criticalInjuries) {
    for (const kind of ["physical", "mental"]) {
      const t = hack.harm.crits[kind];
      if (!t.rows.length) continue;
      made.push(await upsert(RollTable, game.tables, item, `crit:${kind}`, tableData(
        `${name}: ${game.i18n.localize(`YZE.Crit.${kind}`)}`, t.formula, t.rows, tFolder,
        r => [r.effect, r.lethal ? `Lethal: ${r.lethal}${r.timeLimit ? ` (${r.timeLimit})` : ""}` : "", r.healing ? `Healing time: ${r.healing}` : ""].filter(Boolean).map(esc).join("<br>")
      )));
    }
  }
  if (hack.push.cost === "stressDice" && hack.push.panic.rows.length) {
    made.push(await upsert(RollTable, game.tables, item, "panic", tableData(`${name}: ${game.i18n.localize("YZE.Roll.Panic")}`, hack.push.panic.formula, hack.push.panic.rows, tFolder, r => esc(r.description))));
  }
  if (hack.modules.magic && hack.magic.mishaps.rows.length) {
    made.push(await upsert(RollTable, game.tables, item, "mishaps", tableData(`${name}: ${game.i18n.localize("YZE.Magic.Mishap")}`, hack.magic.mishaps.formula, hack.magic.mishaps.rows, tFolder, r => esc(r.description))));
  }

  // A rules reference journal that says what this hack switched on.
  const jFolder = await folderFor("JournalEntry", name);
  made.push(await upsert(JournalEntry, game.journal, item, "guide", {
    name: `${name}: ${game.i18n.localize("YZE.Hack.Guide")}`,
    folder: jFolder.id,
    pages: guidePages(item)
  }));
  return made.filter(Boolean);
}

function guidePages(item) {
  const h = item.system;
  const T = h.identity.terms;
  const page = (name, content, sort) => ({ name, type: "text", text: { format: 1, content }, sort });
  const li = items => `<ul>${items.map(i => `<li>${i}</li>`).join("")}</ul>`;
  const pages = [];
  const modules = Object.entries(h.modules).filter(([, on]) => on).map(([k]) => game.i18n.localize(`YZE.Module.${k}`));
  pages.push(page(game.i18n.localize("YZE.Hack.Overview"), `${h.identity.pitch || ""}
    <h2>${game.i18n.localize("YZE.Builder.Step.modules")}</h2>${li(modules.map(esc))}
    <h2>${game.i18n.localize("YZE.Builder.Step.stats")}</h2>
    <p>${game.i18n.localize(`YZE.Dice.SystemHint.${h.dice.system}`)}</p>
    ${li(h.attributes.map(a => `<strong>${esc(a.label)}</strong>: ${h.skills.filter(s => s.attribute === a.key).map(s => esc(s.label)).join(", ")}`))}`, 0));
  pages.push(page(T.push, `<p>${game.i18n.localize(`YZE.Push.CostHint.${h.push.cost}`)}</p>
    <p>${game.i18n.format("YZE.Push.MaxHint", { n: h.push.maxPushes })}</p>`, 100));
  const harm = h.harm.model === "tracks"
    ? li(h.harm.tracks.map(t => `<strong>${esc(t.label)}</strong> = <code>${esc(t.formula)}</code>`))
    : `<p>${game.i18n.localize(`YZE.Harm.ModelHint.${h.harm.model}`)}</p>`;
  pages.push(page(game.i18n.localize("YZE.Builder.Step.harm"), `${harm}
    ${h.modules.conditions ? `<h3>${game.i18n.localize("YZE.Module.conditions")}</h3>${li(h.harm.conditions.map(c => `${esc(c.label)} (${game.i18n.localize(`YZE.Category.${c.category}`)})`))}` : ""}
    ${h.modules.stressRolls ? `<h3>${game.i18n.localize("YZE.Stress.Factors")}</h3>${li(SRD_STRESS_FACTORS.map(([f, n]) => `${esc(f)}: ${n}`))}` : ""}`, 200));
  if (h.elements.length) pages.push(page(game.i18n.localize("YZE.Builder.Elements"), li(h.elements.map(e => `<strong>${esc(e.label)}</strong>: ${esc(e.description)}`)), 300));
  if (h.modules.travel) {
    const rows = h.travel.terrain.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.speed)}</td><td>${esc(t.driving)}</td><td>${esc(t.foraging)}</td><td>${esc(t.hunting)}</td><td>${esc(t.encounter)}</td></tr>`).join("");
    pages.push(page(game.i18n.localize("YZE.Builder.Step.travel"), `<h3>${game.i18n.localize("YZE.Travel.Tasks")}</h3>${li(h.travel.tasks.map(esc))}
      <table><thead><tr><th>${game.i18n.localize("YZE.Travel.Terrain")}</th><th>${game.i18n.localize("YZE.Travel.Speed")}</th><th>${game.i18n.localize("YZE.Travel.Driving")}</th><th>${game.i18n.localize("YZE.Travel.Foraging")}</th><th>${game.i18n.localize("YZE.Travel.Hunting")}</th><th>${game.i18n.localize("YZE.Travel.Encounter")}</th></tr></thead><tbody>${rows}</tbody></table>`, 400));
  }
  const adv = h.advancement;
  pages.push(page(game.i18n.localize("YZE.Builder.Step.advancement"), adv.mode === "usage"
    ? `<p>${game.i18n.format("YZE.Advancement.UsageHint", { s: adv.usageSuccess, f: adv.usageFailure, m: adv.usageMultiplier })}</p>`
    : `${li(adv.questions.map(esc))}<p>${game.i18n.format("YZE.Advancement.CostHint", { costs: adv.skillCosts.join(", "), n: adv.newSkillCost, s: adv.specialtyCost, xp: esc(T.xp) })}</p>`, 500));
  if (h.notes) pages.push(page(game.i18n.localize("YZE.Builder.Notes"), h.notes, 600));
  pages.push(page(game.i18n.localize("YZE.License.Title"), `<p>${game.i18n.localize("YZE.License.Notice")}</p>`, 900));
  return pages;
}
