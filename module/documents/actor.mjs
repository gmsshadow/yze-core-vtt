import { getHack, hasModule } from "../helpers/hack.mjs";
import { evaluateInt } from "../helpers/formula.mjs";
import { rollCritical, rollArmor, postCard } from "../dice/rolls.mjs";

const { DialogV2 } = foundry.applications.api;

export class YZEActor extends Actor {
  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    const hack = getHack();
    if (this.type === "vehicle") return;
    // Start every hack attribute and skill at a sensible baseline.
    const step = hack.isStep;
    const base = step ? 8 : 2;
    const attributes = {};
    for (const a of hack.attributes) attributes[a.key] = { value: base, max: base };
    const skills = {};
    for (const s of hack.skills) skills[s.key] = { value: 0, marked: false, usage: 0 };
    const elements = {};
    for (const e of hack.elementsFor("character")) elements[e.key] = { value: e.start };
    this.updateSource({ "system.attributes": attributes, "system.skills": skills, "system.elements": elements });
    if (this.type === "character") this.updateSource({ "prototypeToken.actorLink": true, "prototypeToken.disposition": 1 });
  }

  /* -------------------------------------------- */
  /*  Values                                      */
  /* -------------------------------------------- */

  attributeValue(key) {
    return this.system.attributes?.[key]?.value ?? 0;
  }

  skillValue(key) {
    return this.system.skills?.[key]?.value ?? 0;
  }

  elementValue(key) {
    return Number(this.system.elements?.[key]?.value ?? getHack().element(key)?.start ?? 0);
  }

  async setElement(key, value) {
    const el = getHack().element(key);
    let v = Math.max(el?.min ?? 0, Number(value) || 0);
    const max = this.system.elements?.[key]?.max ?? el?.max;
    if (max) v = Math.min(max, v);
    return this.update({ [`system.elements.${key}.value`]: v });
  }

  addElement(key, delta) {
    return this.setElement(key, this.elementValue(key) + delta);
  }

  /** How many times a roll for this attribute can be pushed (specialties like True Grit add one). */
  pushesAllowed(attributeKey) {
    const hack = getHack();
    if (!hack.push.enabled) return 0;
    const extra = this.items.filter(i => i.type === "specialty" && i.system.extraPush === attributeKey).length;
    return hack.push.maxPushes + (extra ? 1 : 0);
  }

  /** Track max bonuses from specialties (Tough, Hardened), per rank. */
  specialtyTrackBonus() {
    const out = {};
    for (const i of this.items) {
      if (i.type !== "specialty" || !i.system.track || !i.system.trackBonus) continue;
      out[i.system.track] = (out[i.system.track] ?? 0) + i.system.trackBonus * (i.system.rank || 1);
    }
    return out;
  }

  /** Dice penalty from conditions on rolls for this attribute. */
  conditionPenalty(attributeKey) {
    if (!hasModule("conditions")) return 0;
    return this.system.conditionPenalty?.[attributeKey] ?? 0;
  }

  get equippedArmor() {
    return this.items.filter(i => i.type === "armor" && i.system.equipped && !i.system.cover && i.system.rating > 0);
  }

  /** Carry limit from the hack's formula (SRD: Strength x2, or the Strength die size). */
  carryLimit() {
    const vars = this.system.formulaVars?.() ?? {};
    const bonus = this.items.filter(i => i.type === "specialty" && /pack mule/i.test(i.name)).length * 2;
    return evaluateInt(getHack().gear.carryFormula, vars, 0) + bonus;
  }

  get carried() {
    let n = 0;
    for (const i of this.items) {
      if (!["gear", "weapon", "armor"].includes(i.type)) continue;
      // Weapons at hand and worn armor don't count (SRD encumbrance variant).
      if (getHack().gear.encumbranceVariant === "weaponsAtHand" && i.system.equipped && i.type !== "gear") continue;
      const weight = Number(i.system.weight ?? 0) * (i.type === "gear" ? (i.system.quantity || 1) : 1);
      n += weight;
    }
    return Math.round(n * 100) / 100;
  }

  /* -------------------------------------------- */
  /*  Harm                                        */
  /* -------------------------------------------- */

  /**
   * Apply damage or stress using the hack's damage model.
   * @param {object} o
   * @param {number} o.amount
   * @param {string} [o.track]     Track key (tracks model)
   * @param {string} [o.category]  physical | mental, used when no track is given
   * @param {string} [o.attribute] Attribute key (attributes model)
   * @param {boolean} [o.fromPush] Pushed damage never causes a critical injury (SRD p 22)
   * @param {boolean} [o.armor]    Roll armor first (physical attacks)
   * @param {number} [o.critThreshold]
   */
  async applyHarm({ amount, track = "", category = "physical", attribute = "", fromPush = false, armor = false, critThreshold = 0, successes = 0 } = {}) {
    const hack = getHack();
    if (this.type === "vehicle") return this.update({ "system.hull.value": Math.max(0, this.system.hull.value - amount) });
    let dmg = Math.max(0, Number(amount) || 0);
    if (armor && hasModule("armor")) for (const a of this.equippedArmor) dmg = await rollArmor({ actor: this, armor: a, damage: dmg });
    if (dmg <= 0) return;
    const model = hack.harm.model;
    let kind = category;
    let where = "";
    let left = "";

    if (model === "attributes") {
      const key = attribute || hack.attributes.find(a => a.category === category)?.key;
      if (!key) return;
      kind = hack.attributeMap[key]?.category ?? category;
      await this.update({ [`system.attributes.${key}.value`]: Math.max(0, this.attributeValue(key) - dmg) });
      where = hack.attributeMap[key]?.label ?? key;
      left = `${this.system.attributes[key].value}/${this.system.attributes[key].max}`;
    } else if (model === "conditions" && hasModule("conditions")) {
      for (let i = 0; i < dmg; i++) await this.gainCondition(category);
      where = game.i18n.localize(`YZE.Condition.${category}`);
    } else {
      const t = hack.harm.tracks.find(x => x.key === track) ?? hack.trackFor(category);
      if (!t) return;
      kind = t.crit || t.category;
      const state = this.system.tracks[t.key];
      // You can't go below zero; further damage may cause a crit instead.
      const room = Math.max(0, state.value);
      await this.update({ [`system.tracks.${t.key}.damage`]: (this.system._source.tracks?.[t.key]?.damage ?? 0) + Math.min(dmg, room) });
      where = t.label;
      left = `${this.system.tracks[t.key].value}/${this.system.tracks[t.key].max}`;
    }

    // A push already lists its cost on the roll card, so only post when it breaks the character.
    if (!fromPush || this.system.broken) {
      await postCard({
        title: game.i18n.format("YZE.Harm.Took", { name: this.name, n: dmg, where }),
        lines: left ? [game.i18n.format("YZE.Harm.Left", { where, left })] : [],
        outcome: this.system.broken ? "failure" : "info",
        outcomeLabel: this.system.broken ? hack.identity.terms.broken : ""
      }, { actor: this, flags: { type: "harm" } });
    }

    const crits = hasModule("criticalInjuries") && !fromPush && (kind === "physical" || kind === "mental");
    const thresholdCrit = critThreshold && dmg >= critThreshold;
    const successCrit = hack.harm.crits.onTwoSuccesses && successes >= 2;
    if (crits && (this.system.broken || thresholdCrit || successCrit)) {
      if (this.type === "npc" && this.system.minor && this.system.broken) return;
      await rollCritical(this, kind);
    }
  }

  /** Ask which condition of a category to take; returns its label. */
  async gainCondition(category = "physical") {
    const hack = getHack();
    const options = hack.harm.conditions.filter(c => c.category === category && !this.system.conditions?.[c.key]);
    if (!options.length) {
      // SRD: with three conditions of a type already, a fourth one breaks you and causes a critical injury.
      await this.update({ [`system.conditions.broken-${category}`]: true });
      if (hasModule("criticalInjuries")) await rollCritical(this, category);
      return null;
    }
    let key = options[0].key;
    if (options.length > 1) {
      const content = `<div class="form-group"><select name="c">${options.map(c => `<option value="${c.key}">${c.label}</option>`).join("")}</select></div>`;
      key = await DialogV2.prompt({
        window: { title: game.i18n.localize("YZE.Condition.Choose") },
        classes: ["themed", "theme-light", "yze"],
        content,
        ok: { callback: (e, b) => b.form.elements.c.value },
        rejectClose: false
      }) ?? key;
    }
    await this.update({ [`system.conditions.${key}`]: true });
    return hack.harm.conditions.find(c => c.key === key)?.label ?? key;
  }

  async heal(trackKey, n = 1) {
    const cur = this.system._source.tracks?.[trackKey]?.damage ?? 0;
    return this.update({ [`system.tracks.${trackKey}.damage`]: Math.max(0, cur - n) });
  }

  async addInjury(row, kind) {
    return this.createEmbeddedDocuments("Item", [{
      name: row.name,
      type: "injury",
      system: {
        kind, lethal: row.lethal ?? "", timeLimit: row.timeLimit ?? "", effect: row.effect ?? row.description ?? "",
        healing: row.healing ?? "", permanent: /permanent/i.test(row.healing ?? "")
      }
    }]);
  }

  /** Session start or adventure end: refresh elements, Pride and gear uses. */
  async refreshFor(cadence) {
    const hack = getHack();
    const updates = {};
    for (const el of hack.elementsFor("character")) {
      if (el.refresh === cadence || (cadence === "adventure" && el.refresh === "session")) updates[`system.elements.${el.key}.value`] = el.start;
    }
    if (this.type === "character") updates["system.prideUsed"] = false;
    return this.update(updates);
  }

  /** Token bars on tracks edit damage under the hood. */
  async modifyTokenAttribute(attribute, value, isDelta = false, isBar = true) {
    const m = attribute.match(/^tracks\.(\w+)$/);
    if (!m) return super.modifyTokenAttribute(attribute, value, isDelta, isBar);
    const state = this.system.tracks[m[1]];
    if (!state) return this;
    const next = isDelta ? state.value + value : value;
    const damage = Math.max(0, state.max - Math.max(0, Math.min(state.max, next)));
    return this.update({ [`system.tracks.${m[1]}.damage`]: damage });
  }
}
