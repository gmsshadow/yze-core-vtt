import { rollSupply, postCard } from "../dice/rolls.mjs";
import { getHack } from "../helpers/hack.mjs";

export const DEFAULT_ITEM_ICONS = {
  hack: "icons/svg/book.svg",
  specialty: "icons/svg/upgrade.svg",
  gear: "icons/svg/item-bag.svg",
  weapon: "icons/svg/sword.svg",
  armor: "icons/svg/shield.svg",
  injury: "icons/svg/blood.svg",
  spell: "icons/svg/daze.svg"
};

export class YZEItem extends Item {
  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    if (!data.img || data.img === Item.DEFAULT_ICON) {
      const img = DEFAULT_ITEM_ICONS[this.type];
      if (img) this.updateSource({ img });
    }
    // Gear starts with its bonus as the undamaged maximum.
    if (["gear", "weapon"].includes(this.type)) {
      const s = this.system;
      if (s.bonus && !s.bonusMax) this.updateSource({ "system.bonusMax": s.bonus });
      const rel = getHack().gear.reliabilityStart;
      if (getHack().modules.reliability && !s.reliability.max) this.updateSource({ "system.reliability": { value: rel, max: rel } });
    }
    if (this.type === "armor" && this.system.rating && !this.system.ratingMax) this.updateSource({ "system.ratingMax": this.system.rating });
  }

  /** Roll what this item rolls: a supply roll, or post it to chat. */
  async use() {
    const s = this.system;
    if (this.type === "gear" && s.consumable && s.supply > 0) {
      return rollSupply({ actor: this.actor, label: this.name, rating: s.supply, apply: v => this.update({ "system.supply": v }) });
    }
    return postCard({
      title: this.name,
      outcome: "info",
      outcomeLabel: game.i18n.localize(`TYPES.Item.${this.type}`),
      lines: [s.effect, s.description].filter(Boolean)
    }, { actor: this.actor, flags: { type: "item" } });
  }
}
