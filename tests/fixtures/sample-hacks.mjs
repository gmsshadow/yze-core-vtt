/**
 * Structure-only models of the three sample games, used to prove the hack schema can express them.
 * They hold keys, numbers and formulas only: no rules text, tables or setting content from the games.
 */
const el = (key, o = {}) => ({
  key, label: key, description: "", type: "counter", scope: "character", start: 0, min: 0, max: 0,
  maxFormula: "", refresh: "none", spend: "none", spendMax: 1, blocksPush: false, gainOnPush: "none", rollable: false, ...o
});
const track = (key, formula, category, o = {}) => ({ key, label: key, abbr: key.slice(0, 2).toUpperCase(), formula, category, crit: "", breaks: true, ...o });
const attr = (key, category) => ({ key, label: key, abbr: key.slice(0, 3).toUpperCase(), category, description: "" });
const skill = (key, attribute) => ({ key, label: key, attribute, description: "", group: "" });

/** Sleepy Hollow: the SRD dice pool, stress dice pushes, conditions and critical injuries, mounts and vehicles. */
export const sleepyHollow = {
  modules: { conditions: true, criticalInjuries: true, mounts: true, vehicles: true, stressRolls: true },
  skills: [
    ...["might", "endurance", "melee", "craft"].map(k => skill(k, "strength")),
    ...["stealth", "mobility", "marksmanship", "riding"].map(k => skill(k, "agility")),
    ...["scouting", "lore", "survival", "insight"].map(k => skill(k, "wits")),
    ...["manipulation", "performance", "healing", "animalHandling"].map(k => skill(k, "empathy"))
  ],
  push: { cost: "stressDice", stressElement: "stress" },
  elements: [el("stress", { max: 10 })],
  traits: [{ key: "vice", label: "vice", hint: "" }, { key: "virtue", label: "virtue", hint: "" }]
};

/** Welcome to Grimsbury: five attributes, summed tracks, Luck re-rolls, usage-based advancement. */
export const grimsbury = {
  attributes: [attr("strength", "physical"), attr("agility", "physical"), attr("kenning", "mental"), attr("connect", "mental"), attr("mystery", "mental")],
  skills: [
    skill("endurance", "strength"), skill("brawl", "strength"),
    skill("sneak", "agility"), skill("climb", "agility"),
    skill("will", "kenning"), skill("study", "kenning"),
    skill("charm", "connect"), skill("empathy", "connect"),
    skill("magick", "mystery"), skill("sense", "mystery")
  ],
  harm: {
    model: "tracks",
    tracks: [track("health", "strength + endurance + agility", "physical"), track("stress", "kenning + will + connect", "mental")]
  },
  push: { cost: "none" },
  elements: [
    el("luck", { start: 3, max: 3, refresh: "session", spend: "reroll" }),
    el("magickPoints", { maxFormula: "mystery + magick", rollable: true }),
    el("blackMarks"), el("goldStars"), el("money", { type: "supply" })
  ],
  creation: {
    options: [
      { label: "young", attributePoints: 10, skillPoints: 8, note: "", elements: { luck: 1 } },
      { label: "old", attributePoints: 13, skillPoints: 14, note: "", elements: {} }
    ]
  },
  advancement: { mode: "usage", usageSuccess: 2, usageFailure: 1, usageMultiplier: 10 }
};

/** Terminal State: step dice, three skills per attribute, three tracks, per-attribute conditions, Style and a GM Edge pool. */
export const terminalState = {
  dice: { system: "step", attributeMin: 6, attributeMax: 12, skillMax: 12 },
  modules: { conditions: true, criticalInjuries: false, archetypes: true },
  attributes: [attr("body", "physical"), attr("flex", "physical"), attr("tech", "mental"), attr("cool", "mental")],
  skills: [
    ...["force", "endure", "fight"].map(k => skill(k, "body")),
    ...["move", "shoot", "sneak"].map(k => skill(k, "flex")),
    ...["hack", "fix", "analyse"].map(k => skill(k, "tech")),
    ...["talk", "sense", "lead"].map(k => skill(k, "cool"))
  ],
  harm: {
    model: "tracks",
    tracks: [
      track("health", "ceil((body + flex) / 4)", "physical"),
      track("resolve", "ceil((tech + cool) / 4)", "mental"),
      track("firewall", "ceil((flex + tech) / 4)", "other")
    ],
    conditions: [
      { key: "wounded", label: "wounded", category: "physical", attribute: "body" },
      { key: "fatigued", label: "fatigued", category: "physical", attribute: "flex" },
      { key: "confused", label: "confused", category: "mental", attribute: "tech" },
      { key: "unnerved", label: "unnerved", category: "mental", attribute: "cool" }
    ],
    conditionPenalty: 1
  },
  push: { baneSources: ["attribute", "skill"] },
  elements: [
    el("style", { spend: "success", spendMax: 3, blocksPush: true, gainOnPush: "fail" }),
    el("rep"), el("cred", { type: "supply" }),
    el("edge", { scope: "gm" })
  ]
};
