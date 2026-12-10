import { TEMPLATES } from "../config.mjs";
import { YZEActorSheet } from "./base-actor-sheet.mjs";

export class NpcSheet extends YZEActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["npc"],
    position: { width: 640, height: 720 }
  };

  static PARTS = {
    sheet: { template: `${TEMPLATES}/actor/npc-sheet.hbs`, scrollable: [".npc-body"] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.descriptionHTML = await this._enrich(this.actor.system.description);
    context.notesHTML = await this._enrich(this.actor.system.notes);
    return context;
  }
}
