import {
  SYSTEM_CRUSHER_FLAGS,
  SYSTEM_CRUSHER_HEAT,
  isSystemCrusher,
} from "./actions/system-crusher.js";
import { rollDamage } from "./damage-rolls.js";
import { isAutomationEnabled } from "./settings.js";

/**
 * Rolls the heat of an invade and prints Lancer's damage card for the targets
 * that were hit. This matches the "Roll Damage" button on the attack's card.
 * Without targets, Lancer doesn't know if the attack hit, so nothing is rolled.
 */
export async function rollInvadeHeat(state) {
  const { actor, item, data } = state;
  if (!data.invade) return;
  const hits = data.hit_results.filter((result) => result.hit);
  if (hits.length === 0) return;

  const crusher =
    isAutomationEnabled("systemCrusher") && isSystemCrusher(state);
  // The flow is given the actor even if an item was used. Lancer refuses to roll
  // damage for some items, such as NPC tech, and the item isn't needed.
  await rollDamage(
    actor,
    {
      title: `${item?.name || actor.name} DAMAGE`,
      invade: true,
      hit_results: hits,
      damage: crusher ? SYSTEM_CRUSHER_HEAT : [{ type: "Heat", val: "2" }],
    },
    crusher ? SYSTEM_CRUSHER_FLAGS : undefined,
  );
}
