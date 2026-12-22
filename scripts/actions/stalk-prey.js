import { getCardActor } from "../chat-cards.js";
import { watchDamageCard } from "../damage-watch.js";
import { findMark, getMarkData, removeMark } from "../marks.js";
import { isAutomationEnabled } from "../settings.js";

/**
 * Ends Stalk Prey when its target damages the attacker who used it. Lancer's damage
 * card says who deals the damage, so other sources, such as burn, aren't noticed.
 */
export function initStalkPreyHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    if (!message.getFlag("lancer", "damageData")) return;

    watchDamageCard(html, (token) => {
      if (!isAutomationEnabled("stalkPrey")) return undefined;
      const dealer = getCardActor(message);
      const mark = dealer && findMark(dealer, "stalkPrey");
      if (!mark || getMarkData(mark).attackerUuid !== token.actor.uuid)
        return undefined;
      // Heat alone isn't damage
      return async (before, { health }) => {
        if (health < before.health) await removeMark(dealer, "stalkPrey");
      };
    });
  });
}
