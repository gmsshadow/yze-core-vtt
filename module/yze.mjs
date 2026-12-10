/**
 * Year Zero Engine Core for Foundry VTT: a modular system built from the YZE SRD.
 * Build your hack in the Hack Builder, then play.
 */
import { YZE, SYSTEM_ID } from "./config.mjs";
import { HackData } from "./data/hack.mjs";
import {
  CharacterData, NpcData, VehicleData, SpecialtyData, GearData, WeaponData, ArmorData, InjuryData, SpellData
} from "./data/actors.mjs";
import { YZEActor } from "./documents/actor.mjs";
import { YZEItem } from "./documents/item.mjs";
import { YZECombat } from "./combat.mjs";
import { CharacterSheet } from "./sheets/character-sheet.mjs";
import { NpcSheet } from "./sheets/npc-sheet.mjs";
import { VehicleSheet } from "./sheets/vehicle-sheet.mjs";
import { YZEItemSheet } from "./sheets/item-sheet.mjs";
import { registerHandlebarsHelpers, preloadTemplates } from "./helpers/handlebars.mjs";
import { registerSettings } from "./settings.mjs";
import { getHack, refreshHack, applyHackTheme, activeHackItem, setActiveHack, term, hasModule, gmPool, setGmPool } from "./helpers/hack.mjs";
import { onRenderChatMessage } from "./chat.mjs";
import * as rolls from "./dice/rolls.mjs";
import * as diceMath from "./helpers/dice-math.mjs";
import { RollDialog } from "./apps/roll-dialog.mjs";
import { HackBuilder } from "./apps/hack-builder.mjs";
import { CharacterCreator } from "./apps/character-creator.mjs";
import { GmPools } from "./apps/gm-pools.mjs";
import { onReady as landingOnReady, showWelcome, createHack } from "./landing.mjs";
import { generateHackContent } from "./helpers/hack-content.mjs";

Hooks.once("init", () => {
  console.log(`${SYSTEM_ID} | Initialising Year Zero Engine Core`);
  CONFIG.YZE = YZE;

  CONFIG.Actor.dataModels = { character: CharacterData, npc: NpcData, vehicle: VehicleData };
  CONFIG.Item.dataModels = {
    hack: HackData, specialty: SpecialtyData, gear: GearData, weapon: WeaponData,
    armor: ArmorData, injury: InjuryData, spell: SpellData
  };
  CONFIG.Actor.documentClass = YZEActor;
  CONFIG.Item.documentClass = YZEItem;
  CONFIG.Combat.documentClass = YZECombat;
  CONFIG.Dice.rolls.push(rolls.YZERoll);
  CONFIG.Combat.initiative = { formula: "1d10", decimals: 0 };

  CONFIG.Actor.trackableAttributes = {
    character: { bar: ["tracks.health", "tracks.resolve"], value: [] },
    npc: { bar: ["tracks.health", "tracks.resolve"], value: [] },
    vehicle: { bar: ["hull"], value: ["armor"] }
  };

  const { Actors, Items } = foundry.documents.collections;
  Actors.registerSheet(SYSTEM_ID, CharacterSheet, { types: ["character"], makeDefault: true, label: "YZE.Sheet.Character" });
  Actors.registerSheet(SYSTEM_ID, NpcSheet, { types: ["npc"], makeDefault: true, label: "YZE.Sheet.NPC" });
  Actors.registerSheet(SYSTEM_ID, VehicleSheet, { types: ["vehicle"], makeDefault: true, label: "YZE.Sheet.Vehicle" });
  Items.registerSheet(SYSTEM_ID, YZEItemSheet, { makeDefault: true, label: "YZE.Sheet.Item" });

  registerSettings();
  registerHandlebarsHelpers();
  preloadTemplates();

  game.yze = {
    config: YZE,
    rolls,
    diceMath,
    getHack,
    activeHackItem,
    setActiveHack,
    refreshHack,
    hasModule,
    term,
    createHack,
    generateHackContent,
    showWelcome,
    gmPool,
    setGmPool,
    apps: { RollDialog, HackBuilder, CharacterCreator, GmPools },
    openHackBuilder: async () => {
      let item = activeHackItem();
      if (!item) item = await createHack();
      return new HackBuilder(item).render(true);
    },
    openGmPools: () => new GmPools().render(true),
    /** Macro helper: roll a skill for the selected token's actor. */
    rollSkill: (skillKey, actor = null) => {
      actor ??= canvas?.tokens?.controlled[0]?.actor ?? game.user.character;
      if (!actor) return ui.notifications.warn(game.i18n.localize("YZE.Roll.NoActor"));
      return new RollDialog(actor, { skillKey }).render(true);
    }
  };
});

Hooks.once("ready", async () => {
  refreshHack({ render: false });
  applyHackTheme();
  // Players can't write world settings, so a GM applies their GM-pool changes.
  game.socket.on(`system.${SYSTEM_ID}`, data => {
    if (!game.user.isGM || data?.action !== "gmPool") return;
    if (game.users.activeGM?.id !== game.user.id) return;
    setGmPool(data.key, data.value);
  });
  await landingOnReady();
});

Hooks.on("renderChatMessageHTML", onRenderChatMessage);

Hooks.on("updateItem", item => {
  if (item.type === "hack" && activeHackItem()?.uuid === item.uuid) refreshHack();
});

Hooks.on("renderItemDirectory", (app, html) => addDirectoryButton(html, "YZE.Builder.Open", "fa-screwdriver-wrench", () => game.yze.openHackBuilder()));
Hooks.on("renderActorDirectory", (app, html) => {
  if (getHack().elementsFor("gm").length) addDirectoryButton(html, "YZE.GmPools.Title", "fa-skull", () => game.yze.openGmPools(), { players: true });
});

function addDirectoryButton(html, label, icon, onClick, { players = false } = {}) {
  if (!players && !game.user.isGM) return;
  const root = html instanceof HTMLElement ? html : html[0];
  const footer = root?.querySelector(".directory-footer") ?? root?.querySelector(".header-actions");
  if (!footer || footer.querySelector(`[data-yze-button="${label}"]`)) return;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.yzeButton = label;
  button.innerHTML = `<i class="fa-solid ${icon}"></i> ${game.i18n.localize(label)}`;
  button.addEventListener("click", ev => {
    ev.preventDefault();
    onClick();
  });
  footer.append(button);
}
