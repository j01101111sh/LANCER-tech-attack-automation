import { getInvadeKey } from "./actions/invades.js";
import { rollDamage } from "./damage-rolls.js";
import { localize, localizeNotification } from "./i18n.js";
import { isAutomationEnabled } from "./settings.js";
import { getActiveToken } from "./tokens.js";

/**
 * The AP energy damage that attackers take when one of these invades hits, by the
 * invade's key in `INVADES`.
 */
const SELF_DAMAGE = {
  smite: "1d6",
  sear: "1d6",
};

/** Prints Lancer's damage card with the damage that an attacker takes itself. */
export async function rollSelfDamage(actor, key, val) {
  const invade = localize(`settings.${key}.name`);
  // Lancer can only damage tokens on the scene that is shown
  const target = getActiveToken(actor);
  if (!target) {
    ui.notifications.warn(
      localizeNotification(invade, {
        key: "selfDamage.noToken",
        data: { name: actor.name, damage: val },
      }),
    );
    return;
  }
  await rollDamage(actor, {
    title: localize("selfDamage.title", { invade }),
    ap: true,
    hit_results: [{ target, total: "10", hit: true }],
    damage: [{ type: "Energy", val }],
  });
}

/** Rolls the attacker's own damage if its invade hit and deals any. */
export async function rollInvadeSelfDamage(state) {
  const key = getInvadeKey(state);
  if (!(key in SELF_DAMAGE) || !isAutomationEnabled(key)) return;
  if (!state.data.hit_results.some(({ hit }) => hit)) return;
  await rollSelfDamage(state.actor, key, SELF_DAMAGE[key]);
}
