import { rollDamage } from "../damage-rolls.js";
import { localize, localizeNotification } from "../i18n.js";
import { findMark, getMarkTitle } from "../marks.js";
import { isAutomationEnabled } from "../settings.js";
import { getActiveToken } from "../tokens.js";

/**
 * Prints Lancer's damage card with the heat that an attacker takes before it
 * attacks, if it is marked by Shrike Code. This is once for each attack, no matter
 * how many targets it has.
 */
export async function rollShrikeCodeHeat({ actor }) {
  if (!isAutomationEnabled("shrikeCode") || !findMark(actor, "shrikeCode"))
    return;

  const title = getMarkTitle("shrikeCode");
  // Lancer can only damage tokens on the scene that is shown
  const target = getActiveToken(actor);
  if (!target) {
    ui.notifications.warn(
      localizeNotification(title, {
        key: "shrikeCode.noToken",
        data: { name: actor.name },
      }),
    );
    return;
  }
  await rollDamage(actor, {
    title: localize("damage.title", { name: title }),
    hit_results: [{ target, total: "10", hit: true }],
    damage: [{ type: "Heat", val: "2" }],
  });
}
