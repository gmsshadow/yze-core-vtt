/** A small window for world-wide GM pools such as Doom Points (SRD p 9) or Edge. */
import { TEMPLATES } from "../config.mjs";
import { getHack, gmPool, setGmPool } from "../helpers/hack.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class GmPools extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "yze-gm-pools",
    classes: ["themed", "theme-light", "yze", "yze-gm-pools"],
    window: { title: "YZE.GmPools.Title", icon: "fa-solid fa-skull" },
    position: { width: 300, height: "auto" },
    actions: { poolStep: GmPools.#onStep }
  };

  static PARTS = { body: { template: `${TEMPLATES}/apps/gm-pools.hbs` } };

  constructor(options) {
    super(options);
    this._hook = Hooks.on("yzeGmPoolsChanged", () => this.rendered && this.render());
  }

  async _prepareContext() {
    return {
      isGM: game.user.isGM,
      pools: getHack().elementsFor("gm").map(e => ({ key: e.key, label: e.label, description: e.description, value: gmPool(e.key), max: e.max }))
    };
  }

  static #onStep(event, target) {
    if (!game.user.isGM) return;
    const key = target.closest("[data-key]").dataset.key;
    return setGmPool(key, gmPool(key) + Number(target.dataset.delta));
  }

  async close(options) {
    Hooks.off("yzeGmPoolsChanged", this._hook);
    return super.close(options);
  }
}
