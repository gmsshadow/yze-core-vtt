/**
 * Access to the active Hack. Every sheet, dialog and label reads from here.
 */
import { SYSTEM_ID } from "../config.mjs";

let _default = null;
let _cached = null;

/** A Hack built purely from the schema defaults: the SRD with dice pools. */
export function defaultHack() {
  if (!_default) _default = new CONFIG.Item.dataModels.hack({}, {});
  return _default;
}

export function activeHackItem() {
  const uuid = game.settings.get(SYSTEM_ID, "activeHack");
  if (!uuid) return null;
  try {
    const doc = fromUuidSync(uuid);
    return doc?.type === "hack" ? doc : null;
  } catch {
    return null;
  }
}

/** The active hack's system data (falls back to the SRD defaults). */
export function getHack() {
  if (_cached) return _cached;
  _cached = activeHackItem()?.system ?? defaultHack();
  return _cached;
}

export function hackName() {
  return activeHackItem()?.name ?? game.i18n.localize("YZE.Hack.SRD");
}

/** Forget the cached hack, re-derive actors and re-skin open sheets. */
export function refreshHack({ render = true } = {}) {
  _cached = null;
  applyHackTheme();
  for (const actor of game.actors ?? []) actor.reset?.();
  if (!render) return;
  for (const app of foundry.applications.instances.values()) {
    if (app.options?.classes?.includes("yze") && app.rendered) app.render();
  }
}

export function applyHackTheme() {
  const c = getHack().identity.colors;
  const root = document.documentElement.style;
  for (const k of ["primary", "accent", "ink", "paper"]) if (c[k]) root.setProperty(`--yze-${k}`, c[k]);
}

export async function setActiveHack(uuid) {
  await game.settings.set(SYSTEM_ID, "activeHack", uuid ?? "");
  refreshHack();
}

/** A hack term, e.g. term("gm") -> "Referee". */
export function term(key) {
  return getHack().identity.terms[key] || game.i18n.localize(`YZE.Term.${key}`);
}

/** Is a rules module on in the active hack? */
export function hasModule(key) {
  return Boolean(getHack().modules?.[key]);
}

/* -------------------------------------------- */
/*  GM pools                                    */
/* -------------------------------------------- */

export function gmPool(key) {
  const pools = game.settings.get(SYSTEM_ID, "gmPools") ?? {};
  const el = getHack().element(key);
  return Number(pools[key] ?? el?.start ?? 0);
}

export async function setGmPool(key, value) {
  const pools = foundry.utils.deepClone(game.settings.get(SYSTEM_ID, "gmPools") ?? {});
  const el = getHack().element(key);
  let v = Math.max(el?.min ?? 0, Number(value) || 0);
  if (el?.max) v = Math.min(el.max, v);
  pools[key] = v;
  if (game.user.isGM) return game.settings.set(SYSTEM_ID, "gmPools", pools);
  // Players can't write world settings: ask a GM through a socket.
  game.socket.emit(`system.${SYSTEM_ID}`, { action: "gmPool", key, value: v });
}
