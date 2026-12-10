/**
 * Character creation (SRD ch. 2, "Seven steps of creation"), driven by the hack's creation rules:
 * archetype, attributes, skills, specialty, personality traits. It checks budgets and limits as
 * you go but lets you apply anyway, since GMs house-rule creation all the time.
 */
import { TEMPLATES } from "../config.mjs";
import { getHack } from "../helpers/hack.mjs";
import { ratingToSize, sizeToRating } from "../helpers/dice-math.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const STEP = [6, 8, 10, 12];

/** Pure checks, exported for tests. */
export function checkCreation(hack, draft) {
  const c = hack.creation;
  const problems = [];
  const option = c.options.find(o => o.label === draft.option) ?? null;
  const arch = hack.archetypes.find(a => a.key === draft.archetype) ?? null;
  const keyAttr = arch?.keyAttribute ?? "";
  const attrs = draft.attributes ?? {};
  const skills = draft.skills ?? {};
  let attributeLeft = 0;
  let skillLeft = 0;

  if (hack.dice.system === "pool") {
    const budget = option?.attributePoints || c.attributePoints;
    const spent = hack.attributes.reduce((n, a) => n + (Number(attrs[a.key]) || 0), 0);
    attributeLeft = budget - spent;
    if (attributeLeft !== 0) problems.push({ key: "YZE.Creator.Check.AttributePoints", data: { n: attributeLeft } });
    for (const a of hack.attributes) {
      const v = Number(attrs[a.key]) || 0;
      const max = a.key === keyAttr ? c.keyAttributeMax : c.attributeStartMax;
      if (v < c.attributeStartMin || v > max) problems.push({ key: "YZE.Creator.Check.AttributeRange", data: { name: a.label, min: c.attributeStartMin, max } });
    }
    const sBudget = option?.skillPoints || c.skillPoints;
    const sSpent = hack.skills.reduce((n, s) => n + (Number(skills[s.key]) || 0), 0);
    skillLeft = sBudget - sSpent;
    if (skillLeft !== 0) problems.push({ key: "YZE.Creator.Check.SkillPoints", data: { n: skillLeft } });
    for (const s of hack.skills) {
      const v = Number(skills[s.key]) || 0;
      const max = arch?.skills.includes(s.key) ? c.archetypeSkillMax : c.otherSkillMax;
      if (v > max) problems.push({ key: "YZE.Creator.Check.SkillMax", data: { name: s.label, max } });
    }
  } else {
    const base = ratingToSize(c.stepBase) || 8;
    let ups = 0;
    let downs = 0;
    for (const a of hack.attributes) {
      const v = Number(attrs[a.key]) || base;
      const d = STEP.indexOf(v) - STEP.indexOf(base);
      if (d > 0) ups += d; else downs -= d;
    }
    attributeLeft = c.stepIncreases + Math.min(1, downs) - ups;
    if (attributeLeft !== 0) problems.push({ key: "YZE.Creator.Check.StepIncreases", data: { n: attributeLeft } });
    if (downs > 1) problems.push({ key: "YZE.Creator.Check.StepDecrease", data: {} });
    const allowed = {};
    for (const r of c.stepSkills.split(/[,\s]+/).filter(Boolean)) allowed[r.toUpperCase()] = (allowed[r.toUpperCase()] ?? 0) + 1;
    const used = {};
    for (const s of hack.skills) {
      const r = sizeToRating(Number(skills[s.key]) || 0);
      if (r) used[r] = (used[r] ?? 0) + 1;
    }
    for (const [r, n] of Object.entries(used)) {
      if (n > (allowed[r] ?? 0)) problems.push({ key: "YZE.Creator.Check.StepSkills", data: { rating: r, n: allowed[r] ?? 0 } });
    }
    skillLeft = Object.values(allowed).reduce((a, b) => a + b, 0) - Object.values(used).reduce((a, b) => a + b, 0);
    const top = Object.keys(allowed).sort()[0];
    if (arch && top) {
      const topSkill = hack.skills.find(s => sizeToRating(Number(skills[s.key]) || 0) === top);
      if (topSkill && arch.skills.length && !arch.skills.includes(topSkill.key)) problems.push({ key: "YZE.Creator.Check.ArchetypeSkill", data: { rating: top } });
    }
  }
  if (hack.modules.specialties && c.specialtyPicks && (draft.specialties ?? []).filter(Boolean).length < c.specialtyPicks) {
    problems.push({ key: "YZE.Creator.Check.Specialty", data: { n: c.specialtyPicks } });
  }
  return { problems, attributeLeft, skillLeft };
}

export class CharacterCreator extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    const hack = getHack();
    const sys = actor.system;
    this.draft = {
      option: sys.creationOption ?? "",
      archetype: sys.archetype ?? "",
      attributes: Object.fromEntries(hack.attributes.map(a => [a.key, sys.attributes?.[a.key]?.max ?? (hack.isStep ? ratingToSize(hack.creation.stepBase) : hack.creation.attributeStartMin)])),
      skills: Object.fromEntries(hack.skills.map(s => [s.key, sys.skills?.[s.key]?.value ?? 0])),
      specialties: [],
      traits: foundry.utils.deepClone(sys.traits ?? {})
    };
  }

  static DEFAULT_OPTIONS = {
    id: "yze-creator-{id}",
    tag: "form",
    classes: ["themed", "theme-light", "yze", "yze-creator"],
    window: { icon: "fa-solid fa-wand-magic-sparkles", resizable: true },
    position: { width: 760, height: 760 },
    form: { handler: CharacterCreator.#onSubmit, submitOnChange: false, closeOnSubmit: true }
  };

  static PARTS = {
    form: { template: `${TEMPLATES}/apps/creator.hbs`, scrollable: [".creator-body"] }
  };

  get title() {
    return game.i18n.format("YZE.Creator.Title", { name: this.actor.name });
  }

  async _prepareContext() {
    const hack = getHack();
    const d = this.draft;
    const arch = hack.archetypes.find(a => a.key === d.archetype) ?? null;
    const check = checkCreation(hack, d);
    const step = hack.isStep;
    const sizes = [0, ...STEP].map(v => ({ value: v, label: v ? `${sizeToRating(v)} (D${v})` : "—" }));
    const specialtyOptions = hack.specialties.list
      .filter(s => !arch || !s.archetype || s.archetype === arch.key || arch.specialties.includes(s.name))
      .map(s => ({ key: s.name, label: s.name }));
    return {
      hack, isStep: step, terms: hack.identity.terms, modules: hack.modules,
      options: hack.creation.options.map(o => ({ key: o.label, label: o.label, note: o.note, selected: o.label === d.option })),
      archetypes: hack.archetypes.map(a => ({ key: a.key, label: a.label, selected: a.key === d.archetype })),
      archetype: arch,
      attributes: hack.attributes.map(a => ({ ...a, value: d.attributes[a.key], key_: a.key === arch?.keyAttribute, sizes: sizes.filter(s => s.value).map(s => ({ ...s, selected: s.value === d.attributes[a.key] })) })),
      skills: hack.skills.map(s => ({ ...s, value: d.skills[s.key], archetype: arch?.skills.includes(s.key), attribute: hack.attributeMap[s.attribute]?.abbr ?? "", sizes: sizes.map(z => ({ ...z, selected: z.value === d.skills[s.key] })) })),
      specialtyPicks: Array.from({ length: hack.modules.specialties ? hack.creation.specialtyPicks : 0 }, (_, i) => ({ i, value: d.specialties[i] ?? "" })),
      specialtyOptions,
      traits: hack.modules.traits ? hack.traits.map(t => ({ ...t, value: d.traits[t.key] ?? "" })) : [],
      problems: check.problems.map(p => game.i18n.format(p.key, p.data)),
      attributeLeft: check.attributeLeft,
      skillLeft: check.skillLeft,
      budget: step
        ? game.i18n.format("YZE.Creator.StepBudget", { base: hack.creation.stepBase, n: hack.creation.stepIncreases, skills: hack.creation.stepSkills })
        : game.i18n.format("YZE.Creator.PoolBudget", { a: hack.creation.options.find(o => o.label === d.option)?.attributePoints || hack.creation.attributePoints, s: hack.creation.options.find(o => o.label === d.option)?.skillPoints || hack.creation.skillPoints })
    };
  }

  _onChangeForm(formConfig, event) {
    const el = event.target;
    const d = this.draft;
    if (el.name === "option") d.option = el.value;
    else if (el.name === "archetype") d.archetype = el.value;
    else if (el.dataset.attribute) d.attributes[el.dataset.attribute] = Number(el.value) || 0;
    else if (el.dataset.skill) d.skills[el.dataset.skill] = Number(el.value) || 0;
    else if (el.dataset.specialty !== undefined) d.specialties[Number(el.dataset.specialty)] = el.value;
    else if (el.dataset.trait) {
      d.traits[el.dataset.trait] = el.value;
      return;
    }
    this.render();
  }

  static async #onSubmit() {
    const hack = getHack();
    const d = this.draft;
    const arch = hack.archetypes.find(a => a.key === d.archetype) ?? null;
    const option = hack.creation.options.find(o => o.label === d.option) ?? null;
    const updates = {
      "system.archetype": d.archetype,
      "system.keyAttribute": arch?.keyAttribute ?? "",
      "system.creationOption": d.option,
      "system.traits": d.traits,
      "system.created": true
    };
    for (const a of hack.attributes) {
      let v = Number(d.attributes[a.key]) || 0;
      if (!hack.isStep) v += Number(arch?.attributeMods?.[a.key] ?? 0);
      updates[`system.attributes.${a.key}`] = { value: v, max: v };
    }
    for (const s of hack.skills) updates[`system.skills.${s.key}`] = { value: Number(d.skills[s.key]) || 0, marked: false, usage: 0 };
    for (const el of hack.elementsFor("character")) {
      const bonus = Number(option?.elements?.[el.key] ?? 0) + Number(arch?.attributeMods?.[el.key] ?? 0);
      updates[`system.elements.${el.key}.value`] = el.start + bonus;
    }
    for (const t of hack.harm.tracks) updates[`system.tracks.${t.key}`] = { damage: 0, bonus: Number(arch?.attributeMods?.[t.key] ?? 0) };
    await this.actor.update(updates);
    const specialties = d.specialties.filter(Boolean).map(name => {
      const def = hack.specialty(name);
      return { name, type: "specialty", system: { extraPush: def?.extraPush ?? "", track: def?.track ?? "", trackBonus: def?.trackBonus ?? 0, archetype: def?.archetype ?? "", description: def?.description ?? "" } };
    });
    if (specialties.length) await this.actor.createEmbeddedDocuments("Item", specialties);
  }
}
