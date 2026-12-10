import { TEMPLATES } from "../config.mjs";

export function registerHandlebarsHelpers() {
  const H = Handlebars;
  H.registerHelper("yzeJoin", (arr, sep) => (Array.isArray(arr) ? arr.join(typeof sep === "string" ? sep : ", ") : ""));
  H.registerHelper("yzeMods", obj => Object.entries(obj ?? {}).map(([k, v]) => `${k}: ${v > 0 ? "+" : ""}${v}`).join(", "));
  H.registerHelper("yzeInc", n => Number(n) + 1);
  H.registerHelper("yzeIncludes", (arr, v) => Array.isArray(arr) && arr.includes(v));

  /** {{{yzeOptions list selected "valueKey" "labelKey"}}} */
  H.registerHelper("yzeOptions", (list, selected, valueKey, labelKey) => {
    const vk = typeof valueKey === "string" ? valueKey : "key";
    const lk = typeof labelKey === "string" ? labelKey : "label";
    const esc = H.escapeExpression;
    return new H.SafeString((list ?? []).map(o => {
      const v = o[vk];
      const sel = String(v) === String(selected) ? " selected" : "";
      return `<option value="${esc(v)}"${sel}>${esc(o[lk])}</option>`;
    }).join(""));
  });

  const fallback = {
    eq: (a, b) => a === b,
    ne: (a, b) => a !== b,
    lt: (a, b) => a < b,
    gt: (a, b) => a > b,
    not: a => !a,
    and: (...args) => args.slice(0, -1).every(Boolean),
    or: (...args) => args.slice(0, -1).some(Boolean)
  };
  for (const [name, fn] of Object.entries(fallback)) if (!H.helpers[name]) H.registerHelper(name, fn);
}

export const TEMPLATE_PATHS = [
  "actor/tabs", "actor/character-header", "actor/main", "actor/gear", "actor/talents", "actor/bio",
  "actor/npc-sheet", "actor/vehicle-sheet", "actor/parts/stats", "actor/parts/harm", "actor/parts/elements",
  "item/header", "item/body",
  "apps/roll-dialog", "apps/creator", "apps/gm-pools",
  "apps/builder/nav", "apps/builder/step", "apps/builder/footer",
  "apps/builder/modules", "apps/builder/identity", "apps/builder/stats", "apps/builder/characters",
  "apps/builder/harm", "apps/builder/push", "apps/builder/gear", "apps/builder/magic", "apps/builder/travel",
  "apps/builder/advancement", "apps/builder/review", "apps/builder/table",
  "chat/card", "dialog/welcome"
];

export async function preloadTemplates() {
  const paths = Object.fromEntries(TEMPLATE_PATHS.map(p => [p.startsWith("actor/parts/") || p === "apps/builder/table" ? `yze.${p.split("/").at(-1)}` : `${TEMPLATES}/${p}.hbs`, `${TEMPLATES}/${p}.hbs`]));
  return foundry.applications.handlebars.loadTemplates(paths);
}
