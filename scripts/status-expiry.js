import { MODULE_ID, isAutomationEnabled } from "./settings.js";

/**
 * The flag on an active effect that says how many more of its actor's turns have
 * to end before it expires. Only effects that this module added have it.
 */
const TURNS_LEFT = "turnsLeft";

/** Whether it is an actor's turn in any running combat. */
function isTakingTurn(actor) {
  // Lancer has no combatant between turns
  return game.combats.some(
    (combat) => combat.started && combat.combatant?.actor?.uuid === actor.uuid,
  );
}

/**
 * How many of an actor's turns have to end until the end of its next turn. The
 * turn that it is taking right now isn't its next one.
 */
function countTurns(actor) {
  return isTakingTurn(actor) ? 2 : 1;
}

/** Makes a status that was just added last until the end of its actor's next turn. */
export async function startExpiry(actor, effect) {
  await effect.setFlag(MODULE_ID, TURNS_LEFT, countTurns(actor));
}

/**
 * Makes a status that an actor already had last until the end of its next turn,
 * if this module added it. Statuses from other sources are left alone.
 */
export async function extendExpiry(actor, statusId) {
  const turns = countTurns(actor);
  for (const effect of actor.effects) {
    const turnsLeft = effect.getFlag(MODULE_ID, TURNS_LEFT);
    if (effect.statuses.has(statusId) && turnsLeft < turns)
      await effect.setFlag(MODULE_ID, TURNS_LEFT, turns);
  }
}

/** Counts down an actor's statuses, and removes the ones that expire. */
async function endTurn(actor) {
  // Copied because removing effects changes the collection
  for (const effect of [...actor.effects]) {
    const turnsLeft = effect.getFlag(MODULE_ID, TURNS_LEFT);
    if (!turnsLeft) continue;
    try {
      if (turnsLeft > 1)
        await effect.setFlag(MODULE_ID, TURNS_LEFT, turnsLeft - 1);
      else await effect.delete();
    } catch (error) {
      // One failed status shouldn't stop the remaining ones
      console.error(
        "Lancer Tech Attack Automation | Expiring a status failed:",
        error,
      );
      ui.notifications.warn(
        `Couldn't expire ${effect.name} on ${actor.name}. Remove it by hand if needed.`,
      );
    }
  }
}

export function initStatusExpiryHooks() {
  // This runs for the user who changes the turn, while the combat still has the
  // old one. The options are sent to every client along with the update.
  Hooks.on("preUpdateCombat", (combat, changes, options) => {
    // Going back a turn or round doesn't end the current turn, it undoes it
    if (!("turn" in changes) || options.direction < 0) return;
    if (!combat.started || !combat.combatant || changes.turn === combat.turn)
      return;
    options[MODULE_ID] = { endedCombatantId: combat.combatant.id };
  });

  Hooks.on("updateCombat", async (combat, changes, options) => {
    // Only one client should do this, and GMs can edit every actor
    if (!game.users.activeGM?.isSelf) return;
    if (!isAutomationEnabled("expireStatuses")) return;

    const id = options[MODULE_ID]?.endedCombatantId;
    const actor = combat.combatants.get(id)?.actor;
    if (actor) await endTurn(actor);
  });
}
