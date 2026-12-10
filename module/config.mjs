export const SYSTEM_ID = "yze-core";
export const SYSTEM_PATH = `systems/${SYSTEM_ID}`;
export const TEMPLATES = `${SYSTEM_PATH}/templates`;

export const YZE = {
  /** Dice-pool groups in display order, with the CSS class used for each die colour. */
  diceSources: ["attribute", "skill", "gear", "artifact", "stress", "ammo", "advantage"],
  ratings: ["", "D", "C", "B", "A"],
  ratingSizes: { "": 0, D: 6, C: 8, B: 10, A: 12 },
  ranges: ["engaged", "short", "medium", "long", "extreme"],
  difficulty: [
    { value: 3, label: "YZE.Difficulty.trivial" },
    { value: 2, label: "YZE.Difficulty.simple" },
    { value: 1, label: "YZE.Difficulty.easy" },
    { value: 0, label: "YZE.Difficulty.average" },
    { value: -1, label: "YZE.Difficulty.demanding" },
    { value: -2, label: "YZE.Difficulty.hard" },
    { value: -3, label: "YZE.Difficulty.formidable" }
  ],
  pushCosts: ["damageStress", "attributeDamage", "stressDice", "conditions", "doom", "none"],
  harmModels: ["tracks", "attributes", "conditions"],
  artifactSizes: [0, 8, 10, 12]
};
