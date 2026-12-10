/**
 * First-run welcome for the GM: start a hack from the SRD (dice pool or step dice) and open the
 * Hack Builder, or open an existing one.
 */
import { SYSTEM_ID, TEMPLATES } from "./config.mjs";
import { setActiveHack, activeHackItem } from "./helpers/hack.mjs";
import { HackBuilder } from "./apps/hack-builder.mjs";
import { SRD_TRACKS } from "./data/hack.mjs";

const { DialogV2 } = foundry.applications.api;
const { renderTemplate } = foundry.applications.handlebars;

export async function onReady() {
  if (!game.user.isGM) return;
  if (!game.settings.get(SYSTEM_ID, "showWelcome")) return;
  if (game.settings.get(SYSTEM_ID, "welcomeShown") && activeHackItem()) return;
  await showWelcome();
}

/** Create a new hack Item from the SRD defaults. */
export async function createHack({ name, system = "pool" } = {}) {
  const data = { name: name ?? game.i18n.localize("YZE.Hack.NewName"), type: "hack", system: {} };
  if (system === "step") {
    data.system = {
      dice: { system: "step" },
      harm: { tracks: SRD_TRACKS.step.map(t => ({ ...t, breaks: true })) },
      gear: { carryFormula: "strength" },
      push: { baneSources: ["attribute", "skill"] }
    };
  }
  const item = await Item.create(data);
  await setActiveHack(item.uuid);
  return item;
}

export async function showWelcome() {
  const content = await renderTemplate(`${TEMPLATES}/dialog/welcome.hbs`, { active: activeHackItem()?.name ?? "" });
  const choice = await DialogV2.wait({
    window: { title: game.i18n.localize("YZE.Welcome.Title"), icon: "fa-solid fa-dice-six" },
    classes: ["themed", "theme-light", "yze", "yze-welcome"],
    position: { width: 560 },
    content,
    buttons: [
      { action: "pool", label: game.i18n.localize("YZE.Welcome.Pool"), icon: "fa-solid fa-dice-six", default: true },
      { action: "step", label: game.i18n.localize("YZE.Welcome.Step"), icon: "fa-solid fa-dice-d10" },
      { action: "open", label: game.i18n.localize("YZE.Welcome.Open"), icon: "fa-solid fa-screwdriver-wrench" },
      { action: "later", label: game.i18n.localize("YZE.Welcome.Later") }
    ],
    rejectClose: false
  });
  await game.settings.set(SYSTEM_ID, "welcomeShown", true);
  if (choice === "pool" || choice === "step") {
    const item = await createHack({ system: choice });
    return new HackBuilder(item).render(true);
  }
  if (choice === "open") return game.yze.openHackBuilder();
}
