/**
 * The Hack data model. Everything a particular Year Zero Engine game changes lives here; the core
 * engine stays in code. A Hack is a `hack` Item, edited with the Hack Builder.
 *
 * The SRD is modular, so `modules` switches whole rules sections on and off. Builder steps, sheet
 * sections and roll options only appear for modules that are on.
 */
import {
  SRD_ATTRIBUTES, SRD_SKILLS, SRD_SPECIALTIES, SRD_CRITS_PHYSICAL, SRD_CRITS_MENTAL, SRD_PANIC,
  SRD_MISHAPS, SRD_DISCIPLINES, SRD_CONDITIONS, SRD_TRAITS, SRD_XP_QUESTIONS, SRD_TERRAIN, SRD_TRAVEL_TASKS
} from "./srd.mjs";

const f = foundry.data.fields;
const clone = v => () => foundry.utils.deepClone(v);
const str = (initial = "", opts = {}) => new f.StringField({ required: true, blank: true, initial, ...opts });
const int = (initial = 0, opts = {}) => new f.NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
const bool = (initial = false) => new f.BooleanField({ initial });
/** An array field. SRD seed rows are cleaned through the row schema so fields they leave out get their defaults. */
const list = (inner, initial) => new f.ArrayField(inner, initial === undefined ? {} : {
  initial: () => foundry.utils.deepClone(initial).map(v => (inner instanceof f.SchemaField ? inner.clean(v) : v))
});

/** A row of a rolled table. */
const tableRow = (extra = {}) => new f.SchemaField({ min: int(1), max: int(1), name: str(""), description: str(""), ...extra });
const table = (formula, rows, extra = {}) => new f.SchemaField({
  formula: str(formula),
  rows: list(tableRow(extra), rows)
});

/** Health and Resolve (SRD p 5) as formulas over attribute values (dice pool) or die sizes (step dice). */
export const SRD_TRACKS = {
  pool: [
    { key: "health", label: "Health", abbr: "HP", formula: "ceil((strength + agility) / 2) + 1", category: "physical", crit: "physical" },
    { key: "resolve", label: "Resolve", abbr: "RP", formula: "ceil((wits + empathy) / 2) + 1", category: "mental", crit: "mental" }
  ],
  step: [
    { key: "health", label: "Health", abbr: "HP", formula: "ceil((strength + agility) / 4)", category: "physical", crit: "physical" },
    { key: "resolve", label: "Resolve", abbr: "RP", formula: "ceil((wits + empathy) / 4)", category: "mental", crit: "mental" }
  ]
};

export const MODULES = [
  "specialties", "tieredSpecialties", "archetypes", "traits", "pride",
  "conditions", "criticalInjuries", "armor", "stressRolls",
  "encumbrance", "consumables", "gearBonus", "reliability", "artifactDice", "ammoDice",
  "initiativeCards", "magic", "travel", "vehicles", "mounts", "advantage"
];

export class HackData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      /** Rules modules this hack uses. */
      modules: new f.SchemaField({
        specialties: bool(true),
        tieredSpecialties: bool(false),
        archetypes: bool(true),
        traits: bool(true),
        pride: bool(true),
        conditions: bool(false),
        criticalInjuries: bool(true),
        armor: bool(true),
        stressRolls: bool(true),
        encumbrance: bool(true),
        consumables: bool(true),
        gearBonus: bool(true),
        reliability: bool(false),
        artifactDice: bool(false),
        ammoDice: bool(false),
        initiativeCards: bool(true),
        magic: bool(false),
        travel: bool(false),
        vehicles: bool(false),
        mounts: bool(false),
        advantage: bool(false)
      }),

      identity: new f.SchemaField({
        pitch: new f.HTMLField({ required: true, blank: true, initial: "" }),
        cover: str(""),
        colors: new f.SchemaField({
          primary: str("#b3261e"),
          accent: str("#f2c14e"),
          ink: str("#1d1b1a"),
          paper: str("#f6f1e7")
        }),
        terms: new f.SchemaField({
          character: str("Character"),
          gm: str("GM"),
          attribute: str("Attribute"),
          attributes: str("Attributes"),
          skill: str("Skill"),
          skills: str("Skills"),
          specialty: str("Specialty"),
          specialties: str("Specialties"),
          archetype: str("Archetype"),
          push: str("Push"),
          broken: str("Broken"),
          xp: str("XP"),
          gear: str("Gear")
        })
      }),

      /** Dice system: the SRD's two versions. */
      dice: new f.SchemaField({
        system: str("pool", { choices: ["pool", "step"] }),
        attributeMin: int(1, { min: 0 }),
        attributeMax: int(5, { min: 1 }),
        skillMax: int(5, { min: 1 })
      }),

      attributes: list(new f.SchemaField({
        key: str(""), label: str(""), abbr: str(""),
        category: str("physical", { choices: ["physical", "mental"] }),
        description: str("")
      }), SRD_ATTRIBUTES),

      skills: list(new f.SchemaField({
        key: str(""), label: str(""), attribute: str(""), description: str(""),
        /** Optional: a group label shown on the sheet (e.g. "Magickal Focus"). */
        group: str("")
      }), SRD_SKILLS.map(s => ({ ...s, group: "" }))),

      creation: new f.SchemaField({
        attributePoints: int(14, { min: 0 }),
        attributeStartMin: int(2, { min: 0 }),
        attributeStartMax: int(4, { min: 0 }),
        keyAttributeMax: int(5, { min: 0 }),
        skillPoints: int(10, { min: 0 }),
        archetypeSkillMax: int(3, { min: 0 }),
        otherSkillMax: int(1, { min: 0 }),
        /** Step dice: baseline rating, number of one-step increases, skill picks. */
        stepBase: str("C"),
        stepIncreases: int(3, { min: 0 }),
        stepSkills: str("B, C, C, D, D, D"),
        specialtyPicks: int(1, { min: 0 }),
        /** Optional alternative point budgets, e.g. by age. Overrides the points above when picked. */
        options: list(new f.SchemaField({
          label: str(""), attributePoints: int(0), skillPoints: int(0), note: str(""),
          elements: new f.ObjectField()
        }), [])
      }),

      archetypes: list(new f.SchemaField({
        key: str(""), label: str(""), description: str(""),
        keyAttribute: str(""),
        skills: list(str("")),
        specialties: list(str("")),
        /** Attribute adjustments, e.g. { strength: 1, wits: -1 }. */
        attributeMods: new f.ObjectField(),
        gear: str("")
      }), []),

      specialties: new f.SchemaField({
        maxRank: int(3, { min: 1 }),
        list: list(new f.SchemaField({
          name: str(""), description: str(""), archetype: str(""),
          extraPush: str(""), track: str(""), trackBonus: int(0)
        }), SRD_SPECIALTIES.map(s => ({ archetype: "", extraPush: "", track: "", trackBonus: 0, ...s })))
      }),

      traits: list(new f.SchemaField({ key: str(""), label: str(""), hint: str("") }), SRD_TRAITS),

      push: new f.SchemaField({
        enabled: bool(true),
        maxPushes: int(1, { min: 0 }),
        rerollSuccesses: bool(false),
        /** Which dice groups' banes count towards the cost. */
        baneSources: list(str(""), ["attribute"]),
        /** damageStress | attributeDamage | stressDice | conditions | doom | none */
        cost: str("damageStress", { choices: ["damageStress", "attributeDamage", "stressDice", "conditions", "doom", "none"] }),
        /** Gear banes reduce the gear bonus (or reliability). */
        gearDamage: bool(true),
        /** Banes on a push give Willpower Points (SRD p 9). Uses magic.wpElement. */
        willpower: bool(false),
        /** Element key holding stress points (stress dice) or the GM's Doom Points. */
        stressElement: str("stress"),
        doomElement: str("doom"),
        panic: table("1d6", SRD_PANIC)
      }),

      harm: new f.SchemaField({
        /** tracks: Health/Resolve style; attributes: damage to attributes; conditions: count conditions. */
        model: str("tracks", { choices: ["tracks", "attributes", "conditions"] }),
        tracks: list(new f.SchemaField({
          key: str(""), label: str(""), abbr: str(""), formula: str(""),
          category: str("physical", { choices: ["physical", "mental", "other"] }),
          crit: str("", { choices: ["", "physical", "mental"] }),
          /** A broken track takes the character out of action. */
          breaks: bool(true)
        }), SRD_TRACKS.pool.map(t => ({ ...t, breaks: true }))),
        conditions: list(new f.SchemaField({
          key: str(""), label: str(""),
          category: str("physical", { choices: ["physical", "mental"] }),
          /** Optional: the condition only penalises one attribute (e.g. one condition per attribute). */
          attribute: str("")
        }), SRD_CONDITIONS),
        conditionPenalty: int(1, { min: 0 }),
        /** With the conditions model, gaining this many of one type breaks you. */
        conditionsToBreak: int(4, { min: 1 }),
        stressSkill: str("insight"),
        crits: new f.SchemaField({
          physical: table("1d66", SRD_CRITS_PHYSICAL, { lethal: str(""), timeLimit: str(""), healing: str(""), effect: str("") }),
          mental: table("1d66", SRD_CRITS_MENTAL, { lethal: str(""), timeLimit: str(""), healing: str(""), effect: str("") }),
          /** Two or more successes in one attack inflict a crit (an SRD option). */
          onTwoSuccesses: bool(false)
        })
      }),

      /**
       * Extra counters and pools: Willpower Points, stress, Luck, Doom, Style, reputation...
       * scope character: on each sheet; gm: one world-wide pool for the GM.
       */
      elements: list(new f.SchemaField({
        key: str(""), label: str(""), description: str(""),
        type: str("counter", { choices: ["counter", "supply"] }),
        scope: str("character", { choices: ["character", "gm"] }),
        start: int(0), min: int(0), max: int(0),
        /** Optional: a formula for max instead of a fixed number. */
        maxFormula: str(""),
        refresh: str("none", { choices: ["none", "session", "adventure", "rest"] }),
        /** reroll: spend 1 to re-roll a whole roll; success: spend up to spendMax before a roll for successes. */
        spend: str("none", { choices: ["none", "reroll", "success"] }),
        spendMax: int(1, { min: 0 }),
        /** Spending this on a roll means it can't be pushed. */
        blocksPush: bool(false),
        /** Gain 1 when you push: always, only when the push fails, or per bane. */
        gainOnPush: str("none", { choices: ["none", "always", "fail", "bane"] }),
        /** Roll this many D6 as a check (Luck checks). */
        rollable: bool(false)
      }), []),

      gear: new f.SchemaField({
        carryFormula: str("strength * 2"),
        encumbranceVariant: str("standard", { choices: ["standard", "weaponsAtHand"] }),
        /** Generate the SRD's example weapons as Items. */
        srdWeapons: bool(true),
        reliabilityStart: int(5, { min: 0 })
      }),

      combat: new f.SchemaField({
        initiativeFormula: str("1d10"),
        cards: int(10, { min: 2 })
      }),

      magic: new f.SchemaField({
        wpElement: str("willpower"),
        disciplines: list(new f.SchemaField({ key: str(""), label: str(""), description: str("") }), SRD_DISCIPLINES),
        mishaps: table("1d12", SRD_MISHAPS),
        safeCasting: bool(true),
        chanceCasting: bool(true)
      }),

      travel: new f.SchemaField({
        tasks: list(str(""), SRD_TRAVEL_TASKS),
        terrain: list(new f.SchemaField({
          name: str(""), speed: str(""), driving: str(""), foraging: str(""), hunting: str(""), encounter: str("")
        }), SRD_TERRAIN)
      }),

      advancement: new f.SchemaField({
        /** xp: spend XP (SRD); usage: skills improve by use (points per success/failure). */
        mode: str("xp", { choices: ["xp", "usage"] }),
        questions: list(str(""), SRD_XP_QUESTIONS),
        skillCosts: list(int(0), [5, 10, 15, 20, 25]),
        newSkillCost: int(5, { min: 0 }),
        specialtyCost: int(10, { min: 0 }),
        markOnSuccess: bool(true),
        usageSuccess: int(2, { min: 0 }),
        usageFailure: int(1, { min: 0 }),
        usageMultiplier: int(10, { min: 1 })
      }),

      notes: new f.HTMLField({ required: true, blank: true, initial: "" })
    };
  }

  /* -------------------------------------------- */

  get isStep() {
    return this.dice.system === "step";
  }

  get attributeMap() {
    return Object.fromEntries(this.attributes.map(a => [a.key, a]));
  }

  get skillMap() {
    return Object.fromEntries(this.skills.map(s => [s.key, s]));
  }

  trackMap() {
    return Object.fromEntries(this.harm.tracks.map(t => [t.key, t]));
  }

  elementsFor(scope = "character") {
    return this.elements.filter(e => e.scope === scope);
  }

  element(key) {
    return this.elements.find(e => e.key === key) ?? null;
  }

  specialty(name) {
    const n = String(name ?? "").trim().toLowerCase();
    return this.specialties.list.find(s => s.name.toLowerCase() === n) ?? null;
  }

  /** The attribute category (physical/mental) of a skill or attribute key. */
  categoryOf(key) {
    const attr = this.attributeMap[key] ?? this.attributeMap[this.skillMap[key]?.attribute];
    return attr?.category ?? "physical";
  }

  /** The harm track a push bane or attack of this category lands on. */
  trackFor(category) {
    return this.harm.tracks.find(t => t.category === category) ?? this.harm.tracks[0] ?? null;
  }
}
