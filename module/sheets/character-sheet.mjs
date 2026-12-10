import { TEMPLATES } from "../config.mjs";
import { YZEActorSheet } from "./base-actor-sheet.mjs";
import { getHack, hasModule } from "../helpers/hack.mjs";
import { skillCost } from "../helpers/dice-math.mjs";
import { castSpell } from "../dice/rolls.mjs";
import { CharacterCreator } from "../apps/character-creator.mjs";

const { DialogV2 } = foundry.applications.api;
const STEP_SIZES = [0, 6, 8, 10, 12];

export class CharacterSheet extends YZEActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["character"],
    position: { width: 780, height: 840 },
    actions: {
      awardXP: CharacterSheet.#onAwardXP,
      raiseSkill: CharacterSheet.#onRaiseSkill,
      levelUsage: CharacterSheet.#onLevelUsage,
      learnSpecialty: CharacterSheet.#onLearnSpecialty,
      castSpell: CharacterSheet.#onCastSpell,
      openCreator: CharacterSheet.#onOpenCreator
    }
  };

  static PARTS = {
    header: { template: `${TEMPLATES}/actor/character-header.hbs` },
    tabs: { template: `${TEMPLATES}/actor/tabs.hbs` },
    main: { template: `${TEMPLATES}/actor/main.hbs`, scrollable: [""] },
    gear: { template: `${TEMPLATES}/actor/gear.hbs`, scrollable: [""] },
    talents: { template: `${TEMPLATES}/actor/talents.hbs`, scrollable: [""] },
    bio: { template: `${TEMPLATES}/actor/bio.hbs`, scrollable: [""] }
  };

  static TABS = {
    primary: {
      tabs: [
        { id: "main", icon: "fa-solid fa-dice-six" },
        { id: "gear", icon: "fa-solid fa-toolbox" },
        { id: "talents", icon: "fa-solid fa-star" },
        { id: "bio", icon: "fa-solid fa-book-open" }
      ],
      initial: "main",
      labelPrefix: "YZE.Tab"
    }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const hack = getHack();
    const sys = this.actor.system;
    context.archetypes = [{ key: "", label: "—" }, ...hack.archetypes.map(a => ({ key: a.key, label: a.label }))];
    context.archetype = hack.archetypes.find(a => a.key === sys.archetype) ?? null;
    context.traits = hasModule("traits") ? hack.traits.map(t => ({ ...t, value: sys.traits?.[t.key] ?? "" })) : [];
    context.xp = { ...sys.xp, value: sys.xp.value, name: hack.identity.terms.xp, questions: hack.advancement.questions, usage: hack.advancement.mode === "usage", specialtyCost: hack.advancement.specialtyCost };
    context.carryLimit = hasModule("encumbrance") ? Math.max(0, this.actor.carryLimit?.() ?? 0) : 0;
    context.biographyHTML = await this._enrich(sys.details.biography);
    context.notesHTML = await this._enrich(sys.details.notes);
    context.needsCreation = !sys.created && this.actor.isOwner;
    context.casterRanks = this.#casterRanks();
    return context;
  }

  /** Rank in each discipline from magic specialties. */
  #casterRanks() {
    const out = {};
    for (const i of this.actor.items) if (i.type === "specialty" && i.system.discipline) out[i.system.discipline] = Math.max(out[i.system.discipline] ?? 0, i.system.rank);
    return out;
  }

  /* -------------------------------------------- */

  static #onAwardXP(event, target) {
    const n = Number(target.dataset.n ?? 1);
    return this.actor.update({ "system.xp.earned": Math.max(0, this.actor.system.xp.earned + n) });
  }

  /** Raise a skill one level with XP (SRD p 7). Requires a success since the last increase. */
  static async #onRaiseSkill(event, target) {
    const hack = getHack();
    const key = target.closest("[data-skill]").dataset.skill;
    const st = this.actor.system.skills[key];
    const step = hack.isStep;
    const level = step ? STEP_SIZES.indexOf(st.value) : st.value;
    const max = step ? 4 : hack.dice.skillMax;
    if (level >= max) return ui.notifications.warn(game.i18n.localize("YZE.XP.MaxLevel"));
    if (hack.advancement.markOnSuccess && !st.marked) return ui.notifications.warn(game.i18n.localize("YZE.XP.NeedsMark"));
    const cost = level === 0 ? hack.advancement.newSkillCost : skillCost(hack.advancement.skillCosts, level + 1);
    if (this.actor.system.xp.value < cost) return ui.notifications.warn(game.i18n.format("YZE.XP.NotEnough", { n: cost }));
    const ok = await DialogV2.confirm({
      window: { title: hack.skillMap[key]?.label ?? key },
      content: `<p>${game.i18n.format("YZE.XP.ConfirmRaise", { n: cost, name: hack.identity.terms.xp })}</p>`
    });
    if (!ok) return;
    return this.actor.update({
      [`system.skills.${key}.value`]: step ? STEP_SIZES[level + 1] : level + 1,
      [`system.skills.${key}.marked`]: false,
      "system.xp.spent": this.actor.system.xp.spent + cost
    });
  }

  /** Usage advancement: enough usage points raise the skill and reset them. */
  static async #onLevelUsage(event, target) {
    const hack = getHack();
    const key = target.closest("[data-skill]").dataset.skill;
    const st = this.actor.system.skills[key];
    const step = hack.isStep;
    const level = step ? STEP_SIZES.indexOf(st.value) : st.value;
    const need = (level + 1) * hack.advancement.usageMultiplier;
    if (st.usage < need) return ui.notifications.warn(game.i18n.format("YZE.XP.UsageNeeded", { n: need }));
    return this.actor.update({ [`system.skills.${key}.value`]: step ? STEP_SIZES[Math.min(4, level + 1)] : level + 1, [`system.skills.${key}.usage`]: 0 });
  }

  static async #onLearnSpecialty() {
    const hack = getHack();
    const owned = new Set(this.actor.items.filter(i => i.type === "specialty").map(i => i.name.toLowerCase()));
    const options = hack.specialties.list.filter(s => !owned.has(s.name.toLowerCase()) || hack.modules.tieredSpecialties);
    const cost = hack.advancement.specialtyCost;
    const content = `<p>${game.i18n.format("YZE.XP.SpecialtyCost", { n: cost, name: hack.identity.terms.xp })}</p>
      <div class="form-group"><input type="text" name="name" list="yze-specialties" autofocus>
      <datalist id="yze-specialties">${options.map(s => `<option value="${foundry.utils.escapeHTML?.(s.name) ?? s.name}">`).join("")}</datalist></div>`;
    const name = await DialogV2.prompt({
      window: { title: game.i18n.format("YZE.XP.Learn", { term: hack.identity.terms.specialty }) },
      classes: ["themed", "theme-light", "yze"],
      content,
      ok: { callback: (e, b) => b.form.elements.name.value.trim() },
      rejectClose: false
    });
    if (!name) return;
    if (this.actor.system.xp.value < cost) return ui.notifications.warn(game.i18n.format("YZE.XP.NotEnough", { n: cost }));
    const existing = this.actor.items.find(i => i.type === "specialty" && i.name.toLowerCase() === name.toLowerCase());
    await this.actor.update({ "system.xp.spent": this.actor.system.xp.spent + cost });
    if (existing && hack.modules.tieredSpecialties) return existing.update({ "system.rank": Math.min(hack.specialties.maxRank, existing.system.rank + 1) });
    const def = hack.specialty(name);
    return this.actor.createEmbeddedDocuments("Item", [{
      name, type: "specialty",
      system: { extraPush: def?.extraPush ?? "", track: def?.track ?? "", trackBonus: def?.trackBonus ?? 0, description: def?.description ?? "" }
    }]);
  }

  static async #onCastSpell(event, target) {
    const hack = getHack();
    const spell = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (!spell) return;
    const ranks = this.#casterRanks();
    const casterRank = ranks[spell.system.discipline] ?? Math.max(0, ...Object.values(ranks));
    if (spell.system.rank > casterRank + (hack.magic.chanceCasting ? 1 : 0)) return ui.notifications.warn(game.i18n.localize("YZE.Magic.TooHigh"));
    const wpName = hack.element(hack.magic.wpElement)?.label ?? "WP";
    const content = `<div class="form-group"><label>${wpName}</label><input type="number" name="wp" value="1" min="1" max="${this.actor.elementValue(hack.magic.wpElement)}"></div>
      ${hack.magic.safeCasting && spell.system.rank < casterRank ? `<div class="form-group"><label><input type="checkbox" name="safe"> ${game.i18n.localize("YZE.Magic.SafeCasting")}</label></div>` : ""}`;
    const choice = await DialogV2.prompt({
      window: { title: spell.name },
      classes: ["themed", "theme-light", "yze"],
      content,
      ok: { label: game.i18n.localize("YZE.Magic.Cast"), callback: (e, b) => ({ wp: Number(b.form.elements.wp.value) || 1, safe: b.form.elements.safe?.checked ?? false }) },
      rejectClose: false
    });
    if (!choice) return;
    return castSpell({ actor: this.actor, spell, wp: choice.wp, casterRank, safe: choice.safe });
  }

  static #onOpenCreator() {
    return new CharacterCreator(this.actor).render(true);
  }
}
