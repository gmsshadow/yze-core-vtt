/**
 * Chat card buttons. Cards carry their context in message flags; buttons carry small extras in data attributes.
 */
import { SYSTEM_ID } from "./config.mjs";
import { pushRoll, rerollWithElement } from "./dice/rolls.mjs";
import { getHack } from "./helpers/hack.mjs";

export function onRenderChatMessage(message, html) {
  const flags = message.flags?.[SYSTEM_ID];
  if (!flags) return;
  for (const btn of html.querySelectorAll("[data-yze-action]")) {
    if (btn.dataset.gm && !game.user.isGM) {
      btn.remove();
      continue;
    }
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      btn.disabled = true;
      onCardButton(message, btn)
        .catch(err => {
          console.error(err);
          ui.notifications.error(err.message);
        })
        .finally(() => { btn.disabled = false; });
    });
  }
}

async function onCardButton(message, btn) {
  const action = btn.dataset.yzeAction;
  const flags = message.flags[SYSTEM_ID];
  switch (action) {
    case "push":
      return pushRoll(message);
    case "spendReroll":
      return rerollWithElement(message, btn.dataset.element);
    case "applyDamage": {
      const targets = targetActors();
      if (!targets.length) return ui.notifications.warn(game.i18n.localize("YZE.Roll.NoTarget"));
      for (const t of targets) {
        if (!t.isOwner) continue;
        await t.applyHarm({
          amount: Number(btn.dataset.amount),
          category: "physical",
          armor: true,
          critThreshold: Number(btn.dataset.crit) || 0,
          successes: Number(btn.dataset.successes) || 0
        });
      }
      return;
    }
    case "applyStress": {
      const actor = await fromUuid(flags.actorUuid);
      if (!actor?.isOwner) return;
      const hack = getHack();
      const attribute = hack.harm.model === "attributes" ? hack.attributes.find(a => a.category === "mental")?.key : "";
      return actor.applyHarm({ amount: Number(btn.dataset.amount), category: "mental", attribute });
    }
  }
}

/** Targeted tokens' actors, else controlled tokens. */
export function targetActors() {
  const targeted = [...(game.user.targets ?? [])].map(t => t.actor).filter(a => a);
  if (targeted.length) return targeted;
  return canvas?.tokens?.controlled?.map(t => t.actor).filter(a => a) ?? [];
}
