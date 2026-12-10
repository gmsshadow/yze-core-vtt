/**
 * Actor and Item data models. Attributes, skills and harm tracks are keyed objects so the active
 * Hack decides which exist. Dice pool scores are stored as numbers (1-5); step dice ratings are
 * stored as die sizes (6, 8, 10, 12; 0 = no skill), so formulas work the same for both.
 */
import { evaluateInt } from "../helpers/formula.mjs";

const f = foundry.data.fields;
const str = (initial = "") => new f.StringField({ required: true, blank: true, initial });
const int = (initial = 0, opts = {}) => new f.NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
const num = (initial = 0, opts = {}) => new f.NumberField({ required: true, nullable: false, initial, ...opts });
const bool = (initial = false) => new f.BooleanField({ initial });
const html = () => new f.HTMLField({ required: true, blank: true, initial: "" });

/** Hack lookup that also works in Node tests (no game). */
function hack() {
  return globalThis.game?.yze?.getHack?.() ?? null;
}

/* -------------------------------------------- */
/*  Shared: anything with attributes and skills */
/* -------------------------------------------- */

class StatsData extends foundry.abstract.TypeDataModel {
  static statsSchema() {
    return {
      /** value: current score; max: undamaged score (attribute damage). */
      attributes: new f.TypedObjectField(new f.SchemaField({ value: int(2, { min: 0 }), max: int(2, { min: 0 }) })),
      /** value: level (pool) or die size (step); marked: succeeded since last increase; usage: usage points. */
      skills: new f.TypedObjectField(new f.SchemaField({ value: int(0, { min: 0 }), marked: bool(false), usage: int(0, { min: 0 }) })),
      /** Harm tracks store damage taken; max and value are derived from the hack's formula. */
      tracks: new f.TypedObjectField(new f.SchemaField({ damage: int(0, { min: 0 }), bonus: int(0) })),
      conditions: new f.ObjectField(),
      /** Hack element state keyed by element key: { value } */
      elements: new f.ObjectField()
    };
  }

  /** Values for formulas: attribute keys, skill keys and track keys. */
  formulaVars() {
    const vars = {};
    for (const [k, a] of Object.entries(this.attributes ?? {})) vars[k] = a.max ?? a.value;
    for (const [k, s] of Object.entries(this.skills ?? {})) if (!(k in vars)) vars[k] = s.value;
    return vars;
  }

  prepareDerivedData() {
    const h = hack();
    if (!h) return;
    const step = h.isStep;
    // Make sure every hack attribute and skill exists, so sheets and rolls never see undefined.
    for (const a of h.attributes) {
      const cur = this.attributes[a.key] ?? (this.attributes[a.key] = { value: step ? 8 : 2, max: step ? 8 : 2 });
      cur.max = Math.max(cur.max ?? 0, cur.value ?? 0);
    }
    for (const s of h.skills) this.skills[s.key] ??= { value: 0, marked: false, usage: 0 };
    const vars = this.formulaVars();
    const specialtyBonus = this.parent?.items ? this.parent.specialtyTrackBonus?.() ?? {} : {};
    this.broken = false;
    for (const t of h.harm.tracks) {
      const state = this.tracks[t.key] ?? (this.tracks[t.key] = { damage: 0, bonus: 0 });
      state.label = t.label;
      state.max = Math.max(0, evaluateInt(t.formula, vars, 0) + (state.bonus ?? 0) + (specialtyBonus[t.key] ?? 0));
      state.value = Math.max(0, state.max - (state.damage ?? 0));
      state.broken = state.max > 0 && state.value <= 0;
      if (h.harm.model === "tracks" && t.breaks && state.broken) this.broken = true;
    }
    if (h.harm.model === "attributes") {
      this.broken = h.attributes.some(a => (this.attributes[a.key]?.value ?? 1) <= 0);
    }
    // Conditions: count by category, and the dice penalty per attribute.
    const counts = { physical: 0, mental: 0 };
    this.conditionPenalty = {};
    for (const c of h.harm.conditions) {
      if (!this.conditions?.[c.key]) continue;
      counts[c.category] = (counts[c.category] ?? 0) + 1;
      const hit = c.attribute ? [c.attribute] : h.attributes.filter(a => a.category === c.category).map(a => a.key);
      for (const k of hit) this.conditionPenalty[k] = (this.conditionPenalty[k] ?? 0) + h.harm.conditionPenalty;
    }
    this.conditionCounts = counts;
    if (h.modules.conditions) {
      // Broken by a condition you could not take (all of that type already held), flagged by gainCondition.
      if (["physical", "mental"].some(c => this.conditions?.[`broken-${c}`])) this.broken = true;
      if (h.harm.model === "conditions" && Object.values(counts).some(n => n >= h.harm.conditionsToBreak)) this.broken = true;
    }
    for (const el of h.elementsFor("character")) {
      const state = this.elements[el.key] ?? (this.elements[el.key] = { value: el.start });
      state.max = el.maxFormula ? evaluateInt(el.maxFormula, vars, el.max) : el.max;
    }
  }
}

/* -------------------------------------------- */
/*  Character                                   */
/* -------------------------------------------- */

export class CharacterData extends StatsData {
  static defineSchema() {
    return {
      ...this.statsSchema(),
      archetype: str(""),
      keyAttribute: str(""),
      creationOption: str(""),
      traits: new f.ObjectField(),
      prideUsed: bool(false),
      xp: new f.SchemaField({ earned: int(0, { min: 0 }), spent: int(0, { min: 0 }) }),
      details: new f.SchemaField({
        player: str(""),
        pronouns: str(""),
        appearance: str(""),
        biography: html(),
        notes: html()
      }),
      created: bool(false)
    };
  }

  prepareDerivedData() {
    super.prepareDerivedData();
    this.xp.value = Math.max(0, this.xp.earned - this.xp.spent);
  }
}

/* -------------------------------------------- */
/*  NPC                                         */
/* -------------------------------------------- */

export class NpcData extends StatsData {
  static defineSchema() {
    return {
      ...this.statsSchema(),
      role: str(""),
      /** Minor NPCs die when broken (SRD p 21). */
      minor: bool(false),
      description: html(),
      notes: html()
    };
  }
}

/* -------------------------------------------- */
/*  Vehicle                                     */
/* -------------------------------------------- */

export class VehicleData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      kind: str(""),
      passengers: int(1, { min: 0 }),
      maneuverability: int(0, { min: -6, max: 6 }),
      hull: new f.SchemaField({ value: int(4, { min: 0 }), max: int(4, { min: 0 }) }),
      armor: int(0, { min: 0 }),
      speed: str(""),
      aerial: bool(false),
      altitude: int(0, { min: 0 }),
      crew: new f.ArrayField(str("")),
      description: html()
    };
  }

  prepareDerivedData() {
    this.wrecked = this.hull.value <= 0;
  }
}

/* -------------------------------------------- */
/*  Items                                       */
/* -------------------------------------------- */

export class SpecialtyData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      rank: int(1, { min: 1, max: 9 }),
      archetype: str(""),
      /** An attribute whose rolls can be pushed one extra time (True Grit etc). */
      extraPush: str(""),
      /** A track this specialty raises, and by how much per rank (Tough, Hardened). */
      track: str(""),
      trackBonus: int(0),
      /** Magic discipline this specialty unlocks, if any. */
      discipline: str(""),
      description: html()
    };
  }
}

const gearFields = () => ({
  quantity: int(1, { min: 0 }),
  weight: num(1, { min: 0 }),
  /** Gear dice (dice pool) or step modifier (step dice). */
  bonus: int(0, { min: 0 }),
  bonusMax: int(0, { min: 0 }),
  /** Skill keys this gear helps with, comma separated. Blank = any (GM's call). */
  skills: str(""),
  artifact: int(0, { choices: [0, 8, 10, 12] }),
  reliability: new f.SchemaField({ value: int(0, { min: 0 }), max: int(0, { min: 0 }) }),
  equipped: bool(true),
  /** Supply rating for a consumable (supply rolls). 0 = not a consumable. */
  supply: int(0, { min: 0 }),
  consumable: bool(false),
  description: html()
});

export class GearData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return gearFields();
  }

  get broken() {
    return (this.bonusMax > 0 && this.bonus <= 0) || (this.reliability.max > 0 && this.reliability.value <= 0);
  }
}

export class WeaponData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      ...gearFields(),
      skill: str("melee"),
      damage: int(1, { min: 0 }),
      range: str("engaged"),
      grip: str("1H"),
      critThreshold: int(0, { min: 0 }),
      critDie: str(""),
      rateOfFire: int(0, { min: 0 }),
      ammo: new f.SchemaField({ value: int(0, { min: 0 }), max: int(0, { min: 0 }) })
    };
  }

  get broken() {
    return (this.bonusMax > 0 && this.bonus <= 0) || (this.reliability.max > 0 && this.reliability.value <= 0);
  }
}

export class ArmorData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      /** Dice pool: number of dice; step dice: die size. */
      rating: int(1, { min: 0 }),
      ratingMax: int(1, { min: 0 }),
      weight: num(1, { min: 0 }),
      equipped: bool(true),
      /** Cover works only against ranged attacks. */
      cover: bool(false),
      description: html()
    };
  }
}

export class InjuryData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      kind: str("physical"),
      lethal: str(""),
      timeLimit: str(""),
      effect: str(""),
      healing: str(""),
      daysLeft: int(0, { min: 0 }),
      permanent: bool(false),
      description: html()
    };
  }
}

export class SpellData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      discipline: str(""),
      rank: int(1, { min: 1 }),
      range: str(""),
      duration: str(""),
      ritual: bool(false),
      powerWord: bool(false),
      description: html()
    };
  }
}
