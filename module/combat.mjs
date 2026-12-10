/**
 * Initiative (SRD p 15). With the initiativeCards module, each combatant draws a card numbered
 * 1-10 (no repeats) and acts from lowest to highest. Otherwise the hack's formula is rolled.
 */
import { getHack, hasModule } from "./helpers/hack.mjs";
import { SYSTEM_ID } from "./config.mjs";

export class YZECombat extends Combat {
  /** Cards already dealt this combat. */
  get dealt() {
    return new Set(this.combatants.map(c => c.initiative).filter(v => v !== null && v !== undefined));
  }

  async rollInitiative(ids, options = {}) {
    if (!hasModule("initiativeCards")) return super.rollInitiative(ids, options);
    ids = typeof ids === "string" ? [ids] : ids;
    const size = getHack().combat.cards;
    const updates = [];
    const used = this.dealt;
    for (const id of ids) {
      const c = this.combatants.get(id);
      if (!c?.isOwner) continue;
      const deck = Array.from({ length: size }, (_, i) => i + 1).filter(n => !used.has(n));
      // More combatants than cards: start a second deck.
      const pool = deck.length ? deck : Array.from({ length: size }, (_, i) => i + 1);
      const draws = c.actor?.items.some(i => i.type === "specialty" && /fast reflexes/i.test(i.name)) ? 2 : 1;
      const drawn = [];
      for (let i = 0; i < draws && pool.length; i++) drawn.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
      const card = Math.min(...drawn);
      used.add(card);
      updates.push({ _id: id, initiative: card });
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: c.actor, token: c.token }),
        content: `<div class="yze-card outcome-info"><header class="card-header"><h3>${game.i18n.localize("YZE.Combat.Card")}</h3></header><div class="card-die"><span class="die">${card}</span></div>${drawn.length > 1 ? `<p class="card-note">${game.i18n.format("YZE.Combat.DrewTwo", { a: drawn[0], b: drawn[1] })}</p>` : ""}</div>`,
        flags: { [SYSTEM_ID]: { type: "initiative" } }
      });
    }
    if (updates.length) await this.updateEmbeddedDocuments("Combatant", updates);
    return this;
  }

  /** Lowest card acts first. */
  _sortCombatants(a, b) {
    if (!hasModule("initiativeCards")) return super._sortCombatants(a, b);
    const ia = Number.isNumeric(a.initiative) ? a.initiative : Infinity;
    const ib = Number.isNumeric(b.initiative) ? b.initiative : Infinity;
    return (ia - ib) || (a.id > b.id ? 1 : -1);
  }
}
