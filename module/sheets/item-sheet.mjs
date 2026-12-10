import { TEMPLATES, YZE } from "../config.mjs";
import { getHack, activeHackItem, setActiveHack } from "../helpers/hack.mjs";
import { HackBuilder } from "../apps/hack-builder.mjs";

const { ItemSheetV2 } = foundry.applications.sheets;
const { HandlebarsApplicationMixin } = foundry.applications.api;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

export class YZEItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["themed", "theme-light", "yze", "sheet", "item"],
    position: { width: 540, height: "auto" },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      openBuilder: YZEItemSheet.#onOpenBuilder,
      activate: YZEItemSheet.#onActivate,
      use: YZEItemSheet.#onUse
    }
  };

  static PARTS = {
    header: { template: `${TEMPLATES}/item/header.hbs` },
    body: { template: `${TEMPLATES}/item/body.hbs` }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.item;
    const hack = getHack();
    const opt = (list, key = "key", label = "label") => [{ key: "", label: "—" }, ...list.map(x => ({ key: x[key], label: x[label] }))];
    Object.assign(context, {
      item, system: item.system, editable: this.isEditable, isGM: game.user.isGM, hack, modules: hack.modules,
      isStep: hack.isStep, type: item.type, [`is_${item.type}`]: true,
      typeLabel: game.i18n.localize(`TYPES.Item.${item.type}`),
      skillOptions: opt(hack.skills),
      attributeOptions: opt(hack.attributes),
      trackOptions: opt(hack.harm.tracks),
      disciplineOptions: opt(hack.magic.disciplines),
      archetypeOptions: opt(hack.archetypes),
      rangeOptions: YZE.ranges.map(r => ({ key: r, label: game.i18n.localize(`YZE.Range.${r}`) })),
      artifactOptions: YZE.artifactSizes.map(v => ({ key: v, label: v ? `D${v}` : "—" })),
      sizeOptions: [0, 6, 8, 10, 12].map(v => ({ key: v, label: v ? `D${v}` : "—" })),
      kindOptions: ["physical", "mental"].map(k => ({ key: k, label: game.i18n.localize(`YZE.Category.${k}`) })),
      descriptionHTML: await TextEditor.enrichHTML(item.system.description ?? "", { relativeTo: item, secrets: item.isOwner })
    });
    if (item.type === "hack") {
      const h = item.system;
      context.isActive = activeHackItem()?.uuid === item.uuid;
      context.pitchHTML = await TextEditor.enrichHTML(h.identity.pitch ?? "", { relativeTo: item });
      context.summary = {
        dice: game.i18n.localize(`YZE.Dice.System.${h.dice.system}`),
        attributes: h.attributes.map(a => a.label).join(", "),
        skills: h.skills.length,
        harm: game.i18n.localize(`YZE.Harm.Model.${h.harm.model}`),
        push: game.i18n.localize(`YZE.Push.Cost.${h.push.cost}`),
        modules: Object.entries(h.modules).filter(([, on]) => on).map(([k]) => game.i18n.localize(`YZE.Module.${k}`)).join(", ")
      };
    }
    return context;
  }

  static #onOpenBuilder() {
    return new HackBuilder(this.item).render(true);
  }

  static async #onActivate() {
    if (!game.user.isGM) return;
    await setActiveHack(this.item.uuid);
    ui.notifications.info(game.i18n.format("YZE.Hack.Activated", { name: this.item.name }));
    this.render();
  }

  static #onUse() {
    return this.item.use();
  }
}
