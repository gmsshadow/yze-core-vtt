/**
 * The Hack Builder: a step-by-step wizard that edits a `hack` Item.
 *   1 Modules: pick the SRD rules modules this game uses
 *   2 Identity, 3 Dice & stats, 4 Characters, 5 Damage, 6 Pushing & resources,
 *   7 Gear & combat, 8 Magic*, 9 Travel*, 10 Advancement, 11 Review and generate
 * Steps marked * only appear when their module is on. The builder edits a working copy and writes
 * it back on Save, so a half-finished step never breaks a live game.
 */
import { TEMPLATES, YZE } from "../config.mjs";
import { setActiveHack, refreshHack, activeHackItem } from "../helpers/hack.mjs";
import { generateHackContent } from "../helpers/hack-content.mjs";
import { formulaError } from "../helpers/formula.mjs";
import { SRD_TRACKS, MODULES } from "../data/hack.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

export const ALL_STEPS = ["modules", "identity", "stats", "characters", "harm", "push", "gear", "magic", "travel", "advancement", "review"];

/** Steps shown for a hack's modules. */
export function stepsFor(data) {
  return ALL_STEPS.filter(s => (s !== "magic" || data.modules.magic) && (s !== "travel" || data.modules.travel));
}

/** Checks shown on the Review step. Pure, so it is unit tested. */
export function reviewHack(d) {
  const problems = [];
  const dupes = list => list.length !== new Set(list).size || list.some(k => !k);
  const attrKeys = d.attributes.map(a => a.key);
  const skillKeys = d.skills.map(s => s.key);
  if (!d.attributes.length) problems.push(["YZE.Builder.Check.NoAttributes", {}]);
  if (dupes(attrKeys)) problems.push(["YZE.Builder.Check.AttributeKeys", {}]);
  if (dupes(skillKeys)) problems.push(["YZE.Builder.Check.SkillKeys", {}]);
  for (const s of d.skills) if (!attrKeys.includes(s.attribute)) problems.push(["YZE.Builder.Check.SkillAttribute", { name: s.label || s.key }]);
  const names = [...attrKeys, ...skillKeys];
  if (d.harm.model === "tracks") {
    if (!d.harm.tracks.length) problems.push(["YZE.Builder.Check.NoTracks", {}]);
    if (dupes(d.harm.tracks.map(t => t.key))) problems.push(["YZE.Builder.Check.TrackKeys", {}]);
    for (const t of d.harm.tracks) {
      const err = formulaError(t.formula, names);
      if (err || !t.formula) problems.push(["YZE.Builder.Check.Formula", { name: t.label || t.key, error: err || "empty" }]);
    }
  }
  const elKeys = d.elements.map(e => e.key);
  if (dupes(elKeys)) problems.push(["YZE.Builder.Check.ElementKeys", {}]);
  for (const e of d.elements) if (e.maxFormula && formulaError(e.maxFormula, names)) problems.push(["YZE.Builder.Check.Formula", { name: e.label, error: formulaError(e.maxFormula, names) }]);
  if (d.push.enabled && d.push.cost === "stressDice" && !elKeys.includes(d.push.stressElement)) problems.push(["YZE.Builder.Check.StressElement", { key: d.push.stressElement }]);
  if (d.push.enabled && d.push.cost === "doom" && !elKeys.includes(d.push.doomElement)) problems.push(["YZE.Builder.Check.DoomElement", { key: d.push.doomElement }]);
  if (d.modules.magic && !elKeys.includes(d.magic.wpElement)) problems.push(["YZE.Builder.Check.WpElement", { key: d.magic.wpElement }]);
  if (d.push.cost === "conditions" && !d.modules.conditions) problems.push(["YZE.Builder.Check.ConditionsOff", {}]);
  if (d.harm.model === "conditions" && !d.modules.conditions) problems.push(["YZE.Builder.Check.ConditionsOff", {}]);
  for (const a of d.archetypes) {
    if (a.keyAttribute && !attrKeys.includes(a.keyAttribute)) problems.push(["YZE.Builder.Check.ArchetypeAttribute", { name: a.label }]);
    for (const s of a.skills) if (!skillKeys.includes(s)) problems.push(["YZE.Builder.Check.ArchetypeSkill", { name: a.label, skill: s }]);
  }
  if (d.modules.criticalInjuries) {
    for (const kind of ["physical", "mental"]) {
      const t = d.harm.crits[kind];
      const gap = tableGap(t.formula, t.rows);
      if (gap) problems.push(["YZE.Builder.Check.Gap", { table: kind, n: gap }]);
    }
  }
  return problems;
}

/** First uncovered result of a table formula, or 0. D66 only checks 11-66 with digits 1-6. */
export function tableGap(formula, rows) {
  const f = String(formula).toLowerCase().replace(/\s/g, "");
  const values = [];
  if (/^1?d66$/.test(f)) for (let t = 1; t <= 6; t++) for (let u = 1; u <= 6; u++) values.push(t * 10 + u);
  else {
    const m = f.match(/^(\d*)d(\d+)$/);
    if (!m) return 0;
    const n = Number(m[1] || 1);
    const faces = Number(m[2]);
    for (let v = n; v <= n * faces; v++) values.push(v);
  }
  return values.find(v => !rows.some(r => v >= r.min && v <= r.max)) ?? 0;
}

/** Blank rows for each list the builder can add to, by data-kind or the last path segment. */
const BLANKS = {
  attributes: rows => ({ key: `attribute${rows.length + 1}`, label: "", abbr: "", category: "physical", description: "" }),
  skills: (rows, d) => ({ key: `skill${rows.length + 1}`, label: "", attribute: d.attributes[0]?.key ?? "", description: "", group: "" }),
  archetypes: rows => ({ key: `archetype${rows.length + 1}`, label: "", description: "", keyAttribute: "", skills: [], specialties: [], attributeMods: {}, gear: "" }),
  "specialties.list": () => ({ name: "", description: "", archetype: "", extraPush: "", track: "", trackBonus: 0 }),
  traits: rows => ({ key: `trait${rows.length + 1}`, label: "", hint: "" }),
  "creation.options": () => ({ label: "", attributePoints: 0, skillPoints: 0, note: "", elements: {} }),
  "harm.tracks": rows => ({ key: `track${rows.length + 1}`, label: "", abbr: "", formula: "", category: "physical", crit: "", breaks: true }),
  "harm.conditions": rows => ({ key: `condition${rows.length + 1}`, label: "", category: "physical", attribute: "" }),
  elements: rows => ({
    key: `element${rows.length + 1}`, label: "", description: "", type: "counter", scope: "character", start: 0, min: 0, max: 0,
    maxFormula: "", refresh: "none", spend: "none", spendMax: 1, blocksPush: false, gainOnPush: "none", rollable: false
  }),
  "magic.disciplines": rows => ({ key: `discipline${rows.length + 1}`, label: "", description: "" }),
  "travel.terrain": () => ({ name: "", speed: "", driving: "", foraging: "", hunting: "", encounter: "" }),
  questions: () => "",
  "travel.tasks": () => "",
  rows: rows => { const n = (rows.at(-1)?.max ?? 0) + 1; return { min: n, max: n, name: "", description: "", lethal: "", timeLimit: "", effect: "", healing: "" }; }
};

export class HackBuilder extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(item, options = {}) {
    super(options);
    this.item = item;
    this.data = item.system.toObject();
    this.stepId = "modules";
    this.dirty = false;
  }

  static DEFAULT_OPTIONS = {
    id: "yze-hack-builder-{id}",
    tag: "form",
    classes: ["themed", "theme-light", "yze", "hack-builder"],
    window: { icon: "fa-solid fa-screwdriver-wrench", resizable: true },
    position: { width: 1000, height: 780 },
    form: { submitOnChange: false, closeOnSubmit: false },
    actions: {
      goto: HackBuilder.#onGoto,
      next: HackBuilder.#onNext,
      prev: HackBuilder.#onPrev,
      add: HackBuilder.#onAdd,
      remove: HackBuilder.#onRemove,
      move: HackBuilder.#onMove,
      save: HackBuilder.#onSave,
      generate: HackBuilder.#onGenerate,
      exportJSON: HackBuilder.#onExport,
      importJSON: HackBuilder.#onImport,
      pickImage: HackBuilder.#onPickImage,
      resetSRD: HackBuilder.#onResetSRD
    }
  };

  static PARTS = {
    nav: { template: `${TEMPLATES}/apps/builder/nav.hbs` },
    step: { template: `${TEMPLATES}/apps/builder/step.hbs`, scrollable: [".builder-step"] },
    footer: { template: `${TEMPLATES}/apps/builder/footer.hbs` }
  };

  get title() {
    return game.i18n.format("YZE.Builder.Title", { name: this.item.name });
  }

  get steps() {
    return stepsFor(this.data);
  }

  async _prepareContext() {
    const d = this.data;
    const steps = this.steps;
    if (!steps.includes(this.stepId)) this.stepId = steps[0];
    const index = steps.indexOf(this.stepId);
    const opt = (list, key = "key", label = "label") => [{ key: "", label: "—" }, ...list.map(x => ({ key: x[key], label: x[label] || x[key] }))];
    const loc = (prefix, keys) => keys.map(k => ({ key: k, label: game.i18n.localize(`${prefix}.${k}`) }));
    return {
      item: this.item,
      d,
      steps: steps.map((id, i) => ({ id, n: i + 1, label: game.i18n.localize(`YZE.Builder.Step.${id}`), active: id === this.stepId, done: i < index })),
      stepId: this.stepId,
      stepPartial: `${TEMPLATES}/apps/builder/${this.stepId}.hbs`,
      stepTitle: game.i18n.localize(`YZE.Builder.Step.${this.stepId}`),
      stepHint: game.i18n.localize(`YZE.Builder.Hint.${this.stepId}`),
      isFirst: index === 0,
      isLast: index === steps.length - 1,
      dirty: this.dirty,
      isActive: activeHackItem()?.uuid === this.item.uuid,
      isStep: d.dice.system === "step",
      moduleGroups: this.#moduleGroups(),
      diceOptions: loc("YZE.Dice.System", ["pool", "step"]),
      categoryOptions: loc("YZE.Category", ["physical", "mental"]),
      trackCategoryOptions: loc("YZE.Category", ["physical", "mental", "other"]),
      critOptions: [{ key: "", label: "—" }, ...loc("YZE.Category", ["physical", "mental"])],
      harmOptions: loc("YZE.Harm.Model", YZE.harmModels),
      pushOptions: loc("YZE.Push.Cost", YZE.pushCosts),
      baneSourceOptions: ["attribute", "skill", "gear"].map(k => ({ key: k, label: game.i18n.localize(`YZE.Dice.${k}`), checked: d.push.baneSources.includes(k) })),
      elementTypeOptions: loc("YZE.Element.Type", ["counter", "supply"]),
      scopeOptions: loc("YZE.Element.Scope", ["character", "gm"]),
      refreshOptions: loc("YZE.Refresh", ["none", "session", "adventure", "rest"]),
      spendOptions: loc("YZE.Element.Spend", ["none", "reroll", "success"]),
      gainOptions: loc("YZE.Element.Gain", ["none", "always", "fail", "bane"]),
      advancementOptions: loc("YZE.Advancement.Mode", ["xp", "usage"]),
      encumbranceOptions: loc("YZE.Encumbrance", ["standard", "weaponsAtHand"]),
      attributeOptions: opt(d.attributes),
      skillOptions: opt(d.skills),
      trackOptions: opt(d.harm.tracks),
      elementOptions: opt(d.elements),
      archetypeOptions: opt(d.archetypes),
      ratingOptions: ["D", "C", "B", "A"].map(r => ({ key: r, label: r })),
      formulaNames: [...d.attributes.map(a => a.key), ...d.skills.map(s => s.key)].join(", "),
      review: this.#review()
    };
  }

  #moduleGroups() {
    const groups = {
      characters: ["archetypes", "specialties", "tieredSpecialties", "traits", "pride"],
      dice: ["advantage", "gearBonus", "artifactDice", "reliability"],
      harm: ["criticalInjuries", "conditions", "armor", "stressRolls"],
      gear: ["encumbrance", "consumables", "ammoDice", "initiativeCards"],
      worlds: ["magic", "travel", "vehicles", "mounts"]
    };
    return Object.entries(groups).map(([g, keys]) => ({
      label: game.i18n.localize(`YZE.Builder.ModuleGroup.${g}`),
      modules: keys.filter(k => MODULES.includes(k)).map(k => ({
        key: k, on: this.data.modules[k], label: game.i18n.localize(`YZE.Module.${k}`), hint: game.i18n.localize(`YZE.ModuleHint.${k}`)
      }))
    }));
  }

  #review() {
    const d = this.data;
    return {
      problems: reviewHack(d).map(([key, data]) => game.i18n.format(key, data)),
      stats: [
        { label: game.i18n.localize("YZE.Builder.Step.stats"), value: `${game.i18n.localize(`YZE.Dice.System.${d.dice.system}`)}: ${d.attributes.map(a => a.label).join(", ")}` },
        { label: d.identity.terms.skills, value: d.skills.map(s => s.label).join(", ") },
        { label: game.i18n.localize("YZE.Builder.Step.harm"), value: `${game.i18n.localize(`YZE.Harm.Model.${d.harm.model}`)}${d.harm.model === "tracks" ? ` (${d.harm.tracks.map(t => t.label).join(", ")})` : ""}` },
        { label: d.identity.terms.push, value: d.push.enabled ? game.i18n.localize(`YZE.Push.Cost.${d.push.cost}`) : "—" },
        { label: game.i18n.localize("YZE.Builder.Elements"), value: d.elements.map(e => e.label).join(", ") || "—" },
        { label: d.identity.terms.archetype, value: d.archetypes.map(a => a.label).join(", ") || "—" },
        { label: d.identity.terms.specialties, value: d.modules.specialties ? d.specialties.list.length : "—" },
        { label: game.i18n.localize("YZE.Builder.Step.modules"), value: Object.entries(d.modules).filter(([, v]) => v).map(([k]) => game.i18n.localize(`YZE.Module.${k}`)).join(", ") }
      ]
    };
  }

  /* -------------------------------------------- */
  /*  Editing                                     */
  /* -------------------------------------------- */

  _onChangeForm(formConfig, event) {
    const el = event.target;
    if (!el?.name) return;
    let value;
    if (el.type === "checkbox") value = el.checked;
    else if (el.type === "number" || el.dataset.dtype === "Number") value = el.value === "" ? 0 : Number(el.value);
    else if (el.dataset.dtype === "List") value = el.value.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
    else if (el.dataset.dtype === "Lines") value = el.value.split("\n").map(s => s.trim()).filter(Boolean);
    else if (el.dataset.dtype === "NumberList") value = el.value.split(/[,;\s]+/).map(Number).filter(n => Number.isFinite(n));
    else if (el.dataset.dtype === "Mods") value = parseMods(el.value);
    else value = el.value;
    if (el.dataset.key) value = slugify(value);

    if (el.dataset.dtype === "Toggle") {
      // A checkbox that adds or removes a value from a list (bane sources).
      const list = new Set(foundry.utils.getProperty(this.data, el.name) ?? []);
      if (el.checked) list.add(el.value); else list.delete(el.value);
      value = [...list];
    }
    const before = foundry.utils.getProperty(this.data, el.name);
    foundry.utils.setProperty(this.data, el.name, value);

    // Keep keys in step with labels until the GM sets one by hand.
    const m = el.name.match(/^(.+)\.(\d+)\.label$/);
    if (m) {
      const row = foundry.utils.getProperty(this.data, `${m[1]}.${m[2]}`);
      if (row && "key" in row && (!row.key || row._autoKey || /^[a-z]+\d+$/.test(row.key))) {
        row.key = slugify(value);
        row._autoKey = true;
      }
    }
    if (el.name === "dice.system" && before !== value) this.#switchDice(value);
    if (ensureRequiredElements(this.data).length) this.render();
    this.#markDirty();
    if (el.dataset.rerender !== undefined) this.render();
  }

  /** Switching dice systems swaps defaults that only make sense for one of them. */
  #switchDice(system) {
    const d = this.data;
    const from = system === "step" ? "pool" : "step";
    for (const t of d.harm.tracks) {
      const def = SRD_TRACKS[from].find(x => x.key === t.key);
      const to = SRD_TRACKS[system].find(x => x.key === t.key);
      if (def && to && t.formula === def.formula) t.formula = to.formula;
    }
    if (system === "step" && d.gear.carryFormula === "strength * 2") d.gear.carryFormula = "strength";
    if (system === "pool" && d.gear.carryFormula === "strength") d.gear.carryFormula = "strength * 2";
    if (system === "step") d.push.baneSources = ["attribute", "skill"];
    else d.push.baneSources = ["attribute"];
  }

  #flushEditors() {
    for (const el of this.element?.querySelectorAll("prose-mirror[name]") ?? []) {
      const value = el.value;
      if (value === el._value) continue;
      el._setValue?.(value);
      foundry.utils.setProperty(this.data, el.name, value);
      this.#markDirty();
    }
  }

  async _preRender(context, options) {
    this.#flushEditors();
    return super._preRender(context, options);
  }

  #markDirty() {
    if (this.dirty) return;
    this.dirty = true;
    this.element?.classList.add("dirty");
  }

  static #list(target) {
    const path = target.dataset.path;
    return { path, list: foundry.utils.getProperty(this.data, path) };
  }

  static #onGoto(event, target) {
    this.stepId = target.dataset.step;
    this.render();
  }

  static #onNext() {
    const s = this.steps;
    this.stepId = s[Math.min(s.length - 1, s.indexOf(this.stepId) + 1)];
    this.render();
  }

  static #onPrev() {
    const s = this.steps;
    this.stepId = s[Math.max(0, s.indexOf(this.stepId) - 1)];
    this.render();
  }

  static #onAdd(event, target) {
    const { path, list } = HackBuilder.#list.call(this, target);
    if (!Array.isArray(list)) return;
    const kind = target.dataset.kind ?? path;
    const make = BLANKS[kind] ?? BLANKS[path.split(".").at(-1)];
    list.push(make ? make(list, this.data) : {});
    this.#markDirty();
    this.render({ parts: ["step"] });
  }

  static #onRemove(event, target) {
    const { list } = HackBuilder.#list.call(this, target);
    if (!Array.isArray(list)) return;
    list.splice(Number(target.dataset.index), 1);
    this.#markDirty();
    this.render({ parts: ["step"] });
  }

  static #onMove(event, target) {
    const { list } = HackBuilder.#list.call(this, target);
    const i = Number(target.dataset.index);
    const j = i + Number(target.dataset.dir);
    if (!Array.isArray(list) || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.#markDirty();
    this.render({ parts: ["step"] });
  }

  static #onPickImage(event, target) {
    const path = target.dataset.path;
    const fp = new foundry.applications.apps.FilePicker.implementation({
      type: "image",
      current: foundry.utils.getProperty(this.data, path),
      callback: src => {
        foundry.utils.setProperty(this.data, path, src);
        this.#markDirty();
        this.render({ parts: ["step"] });
      }
    });
    return fp.browse();
  }

  static async #onResetSRD() {
    const ok = await DialogV2.confirm({
      window: { title: game.i18n.localize("YZE.Builder.ResetSRD") },
      content: `<p>${game.i18n.localize("YZE.Builder.ResetSRDHint")}</p>`
    });
    if (!ok) return;
    const system = this.data.dice.system;
    this.data = new CONFIG.Item.dataModels.hack({}, {}).toObject();
    if (system === "step") {
      this.data.dice.system = "step";
      this.#switchDice("step");
    }
    this.#markDirty();
    this.render();
  }

  async save() {
    this.#flushEditors();
    const clean = foundry.utils.deepClone(this.data);
    const strip = rows => rows.forEach(r => delete r._autoKey);
    strip(clean.attributes); strip(clean.skills); strip(clean.archetypes); strip(clean.traits);
    strip(clean.harm.tracks); strip(clean.harm.conditions); strip(clean.elements); strip(clean.magic.disciplines);
    await this.item.update({ system: clean }, { diff: false, recursive: false });
    this.data = this.item.system.toObject();
    this.dirty = false;
    this.element?.classList.remove("dirty");
    refreshHack();
    ui.notifications.info(game.i18n.format("YZE.Builder.Saved", { name: this.item.name }));
  }

  static async #onSave() {
    await this.save();
    this.render();
  }

  static async #onGenerate() {
    if (this.dirty) await this.save();
    ui.notifications.info(game.i18n.format("YZE.Builder.Generating", { name: this.item.name }));
    await generateHackContent(this.item);
    await setActiveHack(this.item.uuid);
    ui.notifications.info(game.i18n.format("YZE.Builder.Generated", { name: this.item.name }));
    this.render();
  }

  static async #onExport() {
    if (this.dirty) await this.save();
    const data = this.item.toCompendium(null, { clearOwnership: true, clearFolder: true, keepId: true });
    data.flags ??= {};
    data.flags["yze-core"] = { exportedWith: game.system.version, exportedAt: new Date().toISOString() };
    foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", `yze-hack-${slugify(this.item.name)}.json`);
  }

  static async #onImport() {
    const content = `<div class="form-group"><input type="file" name="file" accept=".json,application/json"></div><p class="hint">${game.i18n.localize("YZE.Builder.ImportHint")}</p>`;
    const file = await DialogV2.prompt({
      window: { title: game.i18n.localize("YZE.Builder.Import") },
      content,
      ok: { callback: (e, b) => b.form.elements.file.files[0] },
      rejectClose: false
    });
    if (!file) return;
    const json = JSON.parse(await foundry.utils.readTextFromFile(file));
    this.data = new CONFIG.Item.dataModels.hack(json.system ?? json, {}).toObject();
    this.#markDirty();
    this.render();
  }

  async close(options = {}) {
    this.#flushEditors();
    if (this.dirty && !options.force) {
      const choice = await DialogV2.wait({
        window: { title: game.i18n.localize("YZE.Builder.Unsaved") },
        content: `<p>${game.i18n.localize("YZE.Builder.UnsavedHint")}</p>`,
        buttons: [
          { action: "save", label: game.i18n.localize("YZE.Builder.Save"), default: true },
          { action: "discard", label: game.i18n.localize("YZE.Builder.Discard") },
          { action: "cancel", label: game.i18n.localize("Cancel") }
        ],
        rejectClose: false
      });
      if (!choice || choice === "cancel") return this;
      if (choice === "save") await this.save();
    }
    return super.close(options);
  }
}

/** Resources the chosen rules depend on (SRD names and defaults). */
const REQUIRED_ELEMENTS = {
  willpower: { label: "Willpower", description: "Willpower Points (SRD p 32): gained from banes on pushed rolls, spent on magic.", start: 0, max: 10 },
  stress: { label: "Stress", description: "Stress level (SRD p 9): add one Stress Die per point.", start: 0, max: 10 },
  doom: { label: "Doom", description: "Doom points (SRD p 9): the GM spends them on complications.", scope: "gm", start: 0, max: 0 }
};

/** Add the resources that the switched-on rules refer to, so the builder never leaves a dangling key. Returns what was added. */
export function ensureRequiredElements(d) {
  const want = [];
  if (d.modules.magic) want.push(d.magic.wpElement || "willpower");
  if (d.push.enabled && d.push.cost === "stressDice") want.push(d.push.stressElement || "stress");
  if (d.push.enabled && d.push.cost === "doom") want.push(d.push.doomElement || "doom");
  if (d.push.enabled && d.push.willpower && d.modules.magic) want.push(d.magic.wpElement || "willpower");
  const added = [];
  for (const key of new Set(want)) {
    if (d.elements.some(e => e.key === key)) continue;
    const base = REQUIRED_ELEMENTS[key] ?? { label: key };
    d.elements.push({
      key, label: base.label, description: base.description ?? "", type: "counter", scope: base.scope ?? "character",
      start: base.start ?? 0, min: 0, max: base.max ?? 0, maxFormula: "", refresh: "none", spend: "none", spendMax: 1,
      blocksPush: false, gainOnPush: "none", rollable: false
    });
    added.push(key);
  }
  return added;
}

/** "strength: 1, wits: -1" -> { strength: 1, wits: -1 } */
export function parseMods(text) {
  const out = {};
  for (const part of String(text ?? "").split(/[,;\n]/)) {
    const m = part.match(/^\s*([\w-]+)\s*[:=]?\s*([+-]?\d+)\s*$/);
    if (m) out[m[1]] = Number(m[2]);
  }
  return out;
}

export function formatMods(obj) {
  return Object.entries(obj ?? {}).map(([k, v]) => `${k}: ${v > 0 ? "+" : ""}${v}`).join(", ");
}

export function slugify(text) {
  return String(text ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-([a-z0-9])/g, (m, c) => c.toUpperCase()) || "key";
}
