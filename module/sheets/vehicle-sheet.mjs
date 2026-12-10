import { TEMPLATES } from "../config.mjs";
import { getHack } from "../helpers/hack.mjs";
import { rollOnTable } from "../dice/rolls.mjs";
import { SRD_VEHICLE_CRITS } from "../data/srd.mjs";

const { ActorSheetV2 } = foundry.applications.sheets;
const { HandlebarsApplicationMixin } = foundry.applications.api;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

export class VehicleSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["themed", "theme-light", "yze", "sheet", "actor", "vehicle"],
    position: { width: 560, height: 620 },
    form: { submitOnChange: true },
    window: { resizable: true },
    actions: {
      vehicleCrit: VehicleSheet.#onCrit,
      removeCrew: VehicleSheet.#onRemoveCrew,
      setHull: VehicleSheet.#onSetHull
    }
  };

  static PARTS = {
    sheet: { template: `${TEMPLATES}/actor/vehicle-sheet.hbs` }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.actor.system;
    Object.assign(context, {
      actor: this.actor, system: sys, editable: this.isEditable, terms: getHack().identity.terms,
      hullBoxes: Array.from({ length: Math.min(30, sys.hull.max) }, (_, i) => ({ n: i + 1, filled: i < sys.hull.value })),
      crew: sys.crew.map(uuid => fromUuidSync(uuid)).filter(a => a).map(a => ({ uuid: a.uuid, name: a.name, img: a.img })),
      descriptionHTML: await TextEditor.enrichHTML(sys.description ?? "", { relativeTo: this.actor, secrets: this.actor.isOwner })
    });
    return context;
  }

  async _onDropActor(event, actor) {
    if (!this.isEditable || actor.type === "vehicle") return;
    const crew = new Set(this.actor.system.crew);
    crew.add(actor.uuid);
    return this.actor.update({ "system.crew": [...crew] });
  }

  static #onCrit() {
    return rollOnTable({ title: game.i18n.localize("YZE.Vehicle.Crit"), formula: "1d12", rows: SRD_VEHICLE_CRITS, actor: this.actor });
  }

  static #onRemoveCrew(event, target) {
    const uuid = target.closest("[data-uuid]").dataset.uuid;
    return this.actor.update({ "system.crew": this.actor.system.crew.filter(u => u !== uuid) });
  }

  static #onSetHull(event, target) {
    let v = Number(target.dataset.value);
    if (v === this.actor.system.hull.value) v -= 1;
    return this.actor.update({ "system.hull.value": Math.max(0, v) });
  }
}
