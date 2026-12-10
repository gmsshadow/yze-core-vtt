import { getHack, hasModule, hackName } from "../helpers/hack.mjs";
import { RollDialog } from "../apps/roll-dialog.mjs";
import { rollCritical, rollSupply, rollD6Pool, rollArmor } from "../dice/rolls.mjs";
import { sizeToRating } from "../helpers/dice-math.mjs";

const { ActorSheetV2 } = foundry.applications.sheets;
const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Shared behaviour for characters and NPCs: attributes, skills, tracks, conditions, elements,
 * items and their roll actions. Everything shown comes from the active hack.
 */
export class YZEActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  _editMode = false;

  static DEFAULT_OPTIONS = {
    classes: ["themed", "theme-light", "yze", "sheet", "actor"],
    form: { submitOnChange: true },
    window: { resizable: true },
    actions: {
      toggleEdit: YZEActorSheet.#onToggleEdit,
      rollSkill: YZEActorSheet.#onRollSkill,
      rollAttribute: YZEActorSheet.#onRollAttribute,
      rollWeapon: YZEActorSheet.#onRollWeapon,
      rollArmor: YZEActorSheet.#onRollArmor,
      rollCrit: YZEActorSheet.#onRollCrit,
      stressCheck: YZEActorSheet.#onStressCheck,
      setTrack: YZEActorSheet.#onSetTrack,
      toggleCondition: YZEActorSheet.#onToggleCondition,
      elementValue: YZEActorSheet.#onElementValue,
      elementRoll: YZEActorSheet.#onElementRoll,
      itemEdit: YZEActorSheet.#onItemEdit,
      itemDelete: YZEActorSheet.#onItemDelete,
      itemUse: YZEActorSheet.#onItemUse,
      itemCreate: YZEActorSheet.#onItemCreate,
      itemToggle: YZEActorSheet.#onItemToggle,
      refresh: YZEActorSheet.#onRefresh
    }
  };

  get isEditMode() {
    return this._editMode && this.isEditable;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const hack = getHack();
    const actor = this.actor;
    const sys = actor.system;
    const step = hack.isStep;
    const dieLabel = v => (step ? (v ? `D${v}` : "—") : String(v));
    const sizeOptions = [0, 6, 8, 10, 12].map(v => ({ value: v, label: v ? `${sizeToRating(v)} (D${v})` : "—" }));

    Object.assign(context, {
      actor, system: sys, source: sys._source, hack, modules: hack.modules, terms: hack.identity.terms,
      hackName: hackName(), isStep: step, editable: this.isEditable, editMode: this.isEditMode,
      owner: actor.isOwner, isGM: game.user.isGM, sizeOptions,
      tabs: this.constructor.TABS?.primary ? this._prepareTabs("primary") : {}
    });

    context.attributes = hack.attributes.map(a => {
      const st = sys.attributes?.[a.key] ?? { value: 0, max: 0 };
      return {
        ...a, value: st.value, max: st.max, die: dieLabel(st.value), damaged: st.value < st.max,
        penalty: actor.conditionPenalty?.(a.key) ?? 0,
        skills: hack.skills.filter(s => s.attribute === a.key).map(s => this._skillRow(s, dieLabel))
      };
    });
    const orphan = hack.skills.filter(s => !hack.attributeMap[s.attribute]);
    context.otherSkills = orphan.map(s => this._skillRow(s, dieLabel));

    context.tracks = hack.harm.model === "tracks" ? hack.harm.tracks.map(t => {
      const st = sys.tracks?.[t.key] ?? { value: 0, max: 0 };
      return { ...t, value: st.value, max: st.max, broken: st.broken, boxes: Array.from({ length: Math.min(30, st.max) }, (_, i) => ({ n: i + 1, filled: i < st.value })) };
    }) : [];
    context.conditions = hasModule("conditions") ? ["physical", "mental"].map(cat => ({
      category: cat,
      label: game.i18n.localize(`YZE.Category.${cat}`),
      list: hack.harm.conditions.filter(c => c.category === cat).map(c => ({ ...c, active: Boolean(sys.conditions?.[c.key]) }))
    })).filter(g => g.list.length) : [];
    context.broken = sys.broken;

    context.elements = hack.elementsFor("character").map(el => {
      const value = actor.elementValue(el.key);
      const max = sys.elements?.[el.key]?.max || el.max;
      return { ...el, value, max, boxes: max && max <= 20 ? Array.from({ length: max }, (_, i) => ({ n: i + 1, filled: i < value })) : null };
    });

    const items = actor.items.contents.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    const by = type => items.filter(i => i.type === type);
    context.specialties = by("specialty").map(i => ({ id: i.id, name: i.name, rank: i.system.rank, tiered: hack.modules.tieredSpecialties }));
    context.weapons = by("weapon").map(i => ({
      id: i.id, name: i.name, img: i.img, bonus: i.system.bonus, damage: i.system.damage, range: i.system.range,
      skill: hack.skillMap[i.system.skill]?.label ?? i.system.skill, broken: i.system.broken,
      ammo: hasModule("ammoDice") && i.system.ammo.max ? `${i.system.ammo.value}/${i.system.ammo.max}` : "",
      reliability: hasModule("reliability") && i.system.reliability.max ? `${i.system.reliability.value}/${i.system.reliability.max}` : "",
      artifact: i.system.artifact ? `D${i.system.artifact}` : ""
    }));
    context.armor = by("armor").map(i => ({ id: i.id, name: i.name, rating: step ? dieLabel(i.system.rating) : i.system.rating, equipped: i.system.equipped, cover: i.system.cover }));
    context.gear = by("gear").map(i => ({
      id: i.id, name: i.name, img: i.img, quantity: i.system.quantity, weight: i.system.weight,
      bonus: i.system.bonus, artifact: i.system.artifact ? `D${i.system.artifact}` : "", broken: i.system.broken,
      consumable: i.system.consumable, supply: i.system.supply, equipped: i.system.equipped,
      reliability: hasModule("reliability") && i.system.reliability.max ? `${i.system.reliability.value}/${i.system.reliability.max}` : ""
    }));
    context.injuries = by("injury").map(i => ({ id: i.id, name: i.name, kind: i.system.kind, effect: i.system.effect, lethal: i.system.lethal, timeLimit: i.system.timeLimit, healing: i.system.healing, daysLeft: i.system.daysLeft }));
    context.spells = by("spell").map(i => ({ id: i.id, name: i.name, rank: i.system.rank, discipline: hack.magic.disciplines.find(d => d.key === i.system.discipline)?.label ?? i.system.discipline }));
    context.carried = actor.carried;
    return context;
  }

  _skillRow(s, dieLabel) {
    const st = this.actor.system.skills?.[s.key] ?? { value: 0, marked: false, usage: 0 };
    const hack = getHack();
    const usageNeeded = hack.advancement.mode === "usage" ? (st.value + 1) * hack.advancement.usageMultiplier : 0;
    return { ...s, value: st.value, die: dieLabel(st.value), marked: st.marked, usage: st.usage, usageNeeded };
  }

  async _preparePartContext(partId, context, options) {
    const ctx = await super._preparePartContext(partId, context, options);
    if (context.tabs?.[partId]) ctx.tab = context.tabs[partId];
    return ctx;
  }

  async _enrich(html) {
    return TextEditor.enrichHTML(html ?? "", { secrets: this.actor.isOwner, relativeTo: this.actor });
  }

  async _onRender(context, options) {
    await super._onRender?.(context, options);
    this.element.classList.toggle("edit-mode", this.isEditMode);
  }

  async _onDropItem(event, item) {
    if (item.type === "hack") {
      ui.notifications.warn(game.i18n.localize("YZE.Hack.NotOnActor"));
      return null;
    }
    return super._onDropItem(event, item);
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static #onToggleEdit() {
    this._editMode = !this._editMode;
    this.render();
  }

  static #onRollSkill(event, target) {
    return new RollDialog(this.actor, { skillKey: target.dataset.key }).render(true);
  }

  static #onRollAttribute(event, target) {
    return new RollDialog(this.actor, { attributeKey: target.dataset.key, skillKey: "" }).render(true);
  }

  static #itemFrom(target) {
    return this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  static #onRollWeapon(event, target) {
    const item = YZEActorSheet.#itemFrom.call(this, target);
    if (item) return new RollDialog(this.actor, { weaponId: item.id, skillKey: item.system.skill }).render(true);
  }

  static async #onRollArmor(event, target) {
    const item = YZEActorSheet.#itemFrom.call(this, target);
    if (!item) return;
    const damage = await DialogV2.prompt({
      window: { title: item.name },
      classes: ["themed", "theme-light", "yze"],
      content: `<div class="form-group"><label>${game.i18n.localize("YZE.Armor.Incoming")}</label><input type="number" name="n" value="1" min="0"></div>`,
      ok: { callback: (e, b) => Number(b.form.elements.n.value) || 0 },
      rejectClose: false
    });
    if (damage) await rollArmor({ actor: this.actor, armor: item, damage });
  }

  static #onRollCrit(event, target) {
    return rollCritical(this.actor, target.dataset.kind || "physical");
  }

  static async #onStressCheck() {
    const hack = getHack();
    const potential = await DialogV2.prompt({
      window: { title: game.i18n.localize("YZE.Stress.Check") },
      classes: ["themed", "theme-light", "yze"],
      content: `<div class="form-group"><label>${game.i18n.localize("YZE.Stress.Potential")}</label><input type="number" name="n" value="1" min="1"></div>`,
      ok: { callback: (e, b) => Number(b.form.elements.n.value) || 0 },
      rejectClose: false
    });
    if (!potential) return;
    return new RollDialog(this.actor, { skillKey: hack.harm.stressSkill, label: game.i18n.localize("YZE.Stress.Check"), stressCheck: { potential } }).render(true);
  }

  static async #onSetTrack(event, target) {
    if (!this.isEditable) return;
    const key = target.closest("[data-track]").dataset.track;
    const st = this.actor.system.tracks[key];
    let value = Number(target.dataset.value);
    if (value === st.value) value -= 1;
    return this.actor.update({ [`system.tracks.${key}.damage`]: Math.max(0, st.max - value) });
  }

  static #onToggleCondition(event, target) {
    const key = target.dataset.key;
    const on = !this.actor.system.conditions?.[key];
    const update = { [`system.conditions.${key}`]: on };
    // Recovering from any condition of a type also ends being broken by conditions of that type.
    const category = getHack().harm.conditions.find(c => c.key === key)?.category;
    if (!on && category) update[`system.conditions.broken-${category}`] = false;
    return this.actor.update(update);
  }

  static #onElementValue(event, target) {
    const key = target.closest("[data-element]").dataset.element;
    const cur = this.actor.elementValue(key);
    let value = target.dataset.value !== undefined ? Number(target.dataset.value) : cur + Number(target.dataset.delta);
    if (target.dataset.value !== undefined && value === cur) value -= 1;
    return this.actor.setElement(key, value);
  }

  static async #onElementRoll(event, target) {
    const key = target.closest("[data-element]").dataset.element;
    const el = getHack().element(key);
    if (!el) return;
    const value = this.actor.elementValue(key);
    if (el.type === "supply") return rollSupply({ actor: this.actor, label: el.label, rating: value, apply: v => this.actor.setElement(key, v) });
    return rollD6Pool({ actor: this.actor, n: value, label: game.i18n.format("YZE.Element.Check", { name: el.label }) });
  }

  static #onItemEdit(event, target) {
    YZEActorSheet.#itemFrom.call(this, target)?.sheet.render(true);
  }

  static async #onItemDelete(event, target) {
    const item = YZEActorSheet.#itemFrom.call(this, target);
    return item?.deleteDialog?.() ?? item?.delete();
  }

  static #onItemUse(event, target) {
    return YZEActorSheet.#itemFrom.call(this, target)?.use();
  }

  static #onItemToggle(event, target) {
    const item = YZEActorSheet.#itemFrom.call(this, target);
    return item?.update({ "system.equipped": !item.system.equipped });
  }

  static async #onItemCreate(event, target) {
    const type = target.dataset.type;
    const name = game.i18n.format("YZE.NewItem", { type: game.i18n.localize(`TYPES.Item.${type}`) });
    const [item] = await this.actor.createEmbeddedDocuments("Item", [{ name, type }]);
    item?.sheet.render(true);
  }

  static #onRefresh(event, target) {
    return this.actor.refreshFor(target.dataset.cadence);
  }
}
