/**
 * The skill roll dialog: pick attribute/skill, gear, difficulty and modifiers, see the dice before
 * rolling. Only options for the hack's modules are shown.
 */
import { TEMPLATES, YZE } from "../config.mjs";
import { getHack, hasModule } from "../helpers/hack.mjs";
import { buildDice, rollSkill } from "../dice/rolls.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class RollDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  /**
   * @param {Actor} actor
   * @param {object} opts { skillKey, attributeKey, weaponId, label, stressCheck, passive }
   */
  constructor(actor, opts = {}, options = {}) {
    super(options);
    this.actor = actor;
    const hack = getHack();
    const skill = opts.skillKey ? hack.skillMap[opts.skillKey] : null;
    const weapon = opts.weaponId ? actor.items.get(opts.weaponId) : null;
    const skillKey = opts.skillKey ?? (weapon ? weapon.system.skill : "");
    this.draft = {
      skillKey: skillKey ?? "",
      attributeKey: opts.attributeKey ?? hack.skillMap[skillKey]?.attribute ?? skill?.attribute ?? hack.attributes[0]?.key,
      weaponId: opts.weaponId ?? "",
      gear: new Set(),
      difficulty: 0,
      modifier: 0,
      advantage: 0,
      ammo: 0,
      pride: false,
      spend: {},
      passive: Boolean(opts.passive),
      label: opts.label ?? null,
      stressCheck: opts.stressCheck ?? null
    };
  }

  static DEFAULT_OPTIONS = {
    id: "yze-roll-{id}",
    tag: "form",
    classes: ["themed", "theme-light", "yze", "yze-roll-dialog"],
    window: { icon: "fa-solid fa-dice-six", resizable: true },
    position: { width: 440, height: "auto" },
    form: { handler: RollDialog.#onSubmit, submitOnChange: false, closeOnSubmit: true }
  };

  static PARTS = {
    form: { template: `${TEMPLATES}/apps/roll-dialog.hbs`, scrollable: [".sources"] }
  };

  get title() {
    return game.i18n.format("YZE.Roll.DialogTitleFor", { name: this.actor.name });
  }

  get weapon() {
    return this.draft.weaponId ? this.actor.items.get(this.draft.weaponId) : null;
  }

  /** Gear that can add dice: equipped gear and weapons with a bonus, or artifact dice. */
  _gear() {
    const hack = getHack();
    if (!hasModule("gearBonus") && !hasModule("artifactDice")) return [];
    return this.actor.items.filter(i => ["gear", "weapon"].includes(i.type) && (i.system.bonus || i.system.artifact) && i.id !== this.draft.weaponId)
      .map(i => {
        const fits = !i.system.skills || i.system.skills.split(",").map(s => s.trim()).includes(this.draft.skillKey);
        return {
          id: i.id, name: i.name, bonus: i.system.bonus, artifact: hasModule("artifactDice") ? i.system.artifact : 0,
          checked: this.draft.gear.has(i.id), fits, broken: i.system.broken,
          label: hack.isStep ? `+${i.system.bonus}` : `${i.system.bonus}D`
        };
      });
  }

  /** Everything the roll needs, from the draft. */
  _ctx() {
    const hack = getHack();
    const weapon = this.weapon;
    const gear = this._gear().filter(g => g.checked && !g.broken);
    let gearBonus = gear.reduce((n, g) => n + (g.bonus || 0), 0);
    const artifact = gear.map(g => g.artifact).filter(Boolean);
    if (weapon && !weapon.system.broken) {
      if (hasModule("gearBonus")) gearBonus += weapon.system.bonus;
      if (hasModule("artifactDice") && weapon.system.artifact) artifact.push(weapon.system.artifact);
    }
    const conditionPenalty = this.actor.conditionPenalty?.(this.draft.attributeKey) ?? 0;
    const modifier = this.draft.difficulty + this.draft.modifier - conditionPenalty;
    const stressEl = hack.push.cost === "stressDice" ? hack.element(hack.push.stressElement) : null;
    const stressDice = stressEl ? this.actor.elementValue(stressEl.key) : 0;
    let autoSuccess = this.draft.pride ? 1 : 0;
    let blocksPush = false;
    for (const [key, n] of Object.entries(this.draft.spend)) {
      autoSuccess += n;
      if (n && hack.element(key)?.blocksPush) blocksPush = true;
    }
    return {
      actor: this.actor,
      attributeKey: this.draft.attributeKey,
      skillKey: this.draft.skillKey,
      modifier,
      gearBonus: hasModule("gearBonus") ? gearBonus : 0,
      artifact,
      stressDice,
      ammoDice: this.draft.ammo,
      advantage: hasModule("advantage") && hack.isStep ? this.draft.advantage : 0,
      weaponId: weapon?.id ?? "",
      gearIds: gear.map(g => g.id),
      autoSuccess,
      passive: this.draft.passive,
      noPush: blocksPush,
      conditionPenalty,
      stressCheck: this.draft.stressCheck
    };
  }

  async _prepareContext() {
    const hack = getHack();
    const ctx = this._ctx();
    const built = buildDice(ctx);
    const weapon = this.weapon;
    const spendable = hack.elementsFor("character").filter(e => e.spend === "success").map(e => ({
      key: e.key, label: e.label, have: this.actor.elementValue(e.key), max: Math.min(e.spendMax || 1, this.actor.elementValue(e.key)),
      value: this.draft.spend[e.key] ?? 0
    })).filter(e => e.have > 0);
    const maxAmmo = weapon && hasModule("ammoDice") && weapon.system.rateOfFire
      ? Math.max(0, Math.min(weapon.system.rateOfFire, (weapon.system.ammo.value || 0) - 1)) : 0;
    return {
      isStep: hack.isStep,
      attributes: hack.attributes.map(a => ({ ...a, value: this.actor.attributeValue(a.key), selected: a.key === this.draft.attributeKey })),
      skills: [{ key: "", label: game.i18n.localize("YZE.Roll.NoSkill") }, ...hack.skills.map(s => ({ ...s, selected: s.key === this.draft.skillKey }))],
      difficulty: YZE.difficulty.map(d => ({ value: d.value, label: game.i18n.localize(d.label), selected: d.value === this.draft.difficulty })),
      gear: this._gear(),
      weapon,
      draft: this.draft,
      dice: built.dice,
      capped: built.capped,
      conditionPenalty: ctx.conditionPenalty,
      showPride: hasModule("pride") && hack.traits.some(t => t.key === "pride") && this.actor.type === "character",
      prideUsed: this.actor.system.prideUsed,
      spendable,
      advantage: hasModule("advantage") && hack.isStep,
      maxAmmo,
      terms: hack.identity.terms
    };
  }

  _onChangeForm(formConfig, event) {
    super._onChangeForm?.(formConfig, event);
    const el = event.target;
    const d = this.draft;
    const hack = getHack();
    if (el.name === "skillKey") {
      d.skillKey = el.value;
      if (el.value) d.attributeKey = hack.skillMap[el.value]?.attribute ?? d.attributeKey;
    } else if (el.name === "attributeKey") d.attributeKey = el.value;
    else if (el.name === "difficulty") d.difficulty = Number(el.value) || 0;
    else if (el.name === "modifier") d.modifier = Number(el.value) || 0;
    else if (el.name === "advantage") d.advantage = Number(el.value) || 0;
    else if (el.name === "ammo") d.ammo = Number(el.value) || 0;
    else if (el.name === "pride") d.pride = el.checked;
    else if (el.name === "passive") d.passive = el.checked;
    else if (el.dataset.spend) d.spend[el.dataset.spend] = Number(el.value) || 0;
    else if (el.dataset.gear) {
      if (el.checked) d.gear.add(el.dataset.gear);
      else d.gear.delete(el.dataset.gear);
    }
    this.render();
  }

  static async #onSubmit() {
    const hack = getHack();
    const ctx = this._ctx();
    const skill = hack.skillMap[ctx.skillKey];
    const attr = hack.attributeMap[ctx.attributeKey];
    ctx.label = this.draft.label ?? this.weapon?.name ?? skill?.label ?? attr?.label ?? "";
    if (this.draft.pride) await this.actor.update({ "system.prideUsed": true });
    for (const [key, n] of Object.entries(this.draft.spend)) if (n) await this.actor.addElement(key, -n);
    const message = await rollSkill(ctx);
    // Ammo spent: the sum of the ammo dice plus one (SRD p 19).
    if (this.weapon && hasModule("ammoDice") && this.weapon.system.ammo.max) {
      const dice = message.flags["yze-core"].dice.filter(d => d.source === "ammo");
      const spent = dice.reduce((n, d) => n + d.result, 0) + 1;
      await this.weapon.update({ "system.ammo.value": Math.max(0, this.weapon.system.ammo.value - spent) });
    }
  }
}
