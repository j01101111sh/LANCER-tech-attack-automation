import { localize } from "./i18n.js";
import { alwaysExpires } from "./marks.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";
import { findAdjacentCharacters } from "./tokens.js";

/**
 * The flag on an active effect that says how many more of its actor's turns have
 * to end before it expires. Only effects that this module added have this flag or
 * the next one.
 */
const TURNS_LEFT = "turnsLeft";

/**
 * The flag on an active effect that lasts until its actor ends a turn without
 * being adjacent to any character.
 */
const UNTIL_ALONE = "untilAlone";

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

/** Whether no other character is adjacent to a token. */
function isAlone(token) {
  return findAdjacentCharacters(token).length === 0;
}

/** The functions to call when an effect ended with its actor's turn. */
const expiryCallbacks = [];

/**
 * Calls a function on the GM's client whenever an effect has just ended because its
 * actor's turn did.
 * @param {Function} callback - Gets the effect and the token of its actor.
 */
export function onExpiry(callback) {
  expiryCallbacks.push(callback);
}

/**
 * Makes a status that was just added end by itself.
 * @param {boolean} [untilAlone] - Whether it lasts until its actor ends a turn
 * away from other characters, instead of until the end of its next turn.
 */
export async function startExpiry(actor, effect, untilAlone = false) {
  if (untilAlone) await effect.setFlag(MODULE_ID, UNTIL_ALONE, true);
  else await effect.setFlag(MODULE_ID, TURNS_LEFT, countTurns(actor));
}

/**
 * Makes a status that an actor already had last at least as long as a new one
 * would, if this module added it. Statuses from other sources are left alone.
 */
export async function extendExpiry(actor, statusId, untilAlone = false) {
  const turns = countTurns(actor);
  for (const effect of actor.effects) {
    if (!effect.statuses.has(statusId)) continue;
    const turnsLeft = effect.getFlag(MODULE_ID, TURNS_LEFT) ?? 0;
    const wasUntilAlone = !!effect.getFlag(MODULE_ID, UNTIL_ALONE);
    if (!turnsLeft && !wasUntilAlone) continue;

    if (untilAlone && !wasUntilAlone)
      await effect.setFlag(MODULE_ID, UNTIL_ALONE, true);
    if (!untilAlone && turnsLeft < turns)
      await effect.setFlag(MODULE_ID, TURNS_LEFT, turns);
  }
}

/** Counts a turn that ended for one status, and removes it if it expires. */
async function endTurnForEffect(effect, token) {
  const turnsLeft = effect.getFlag(MODULE_ID, TURNS_LEFT) ?? 0;
  const untilAlone = !!effect.getFlag(MODULE_ID, UNTIL_ALONE);
  if (!turnsLeft && !untilAlone) return;

  // If it has both, it ends when the longer one does
  const staysUntilAlone = untilAlone && !isAlone(token);
  if (turnsLeft <= 1 && !staysUntilAlone) {
    await effect.delete();
    for (const callback of expiryCallbacks) await callback(effect, token);
    return;
  }
  if (turnsLeft > 0) await effect.setFlag(MODULE_ID, TURNS_LEFT, turnsLeft - 1);
  if (untilAlone && !staysUntilAlone)
    await effect.setFlag(MODULE_ID, UNTIL_ALONE, false);
}

/** Counts down a combatant's statuses, and removes the ones that expire. */
async function endTurn({ actor, token }) {
  // Copied because removing effects changes the collection
  const isEnabled = isAutomationEnabled("expireStatuses");
  for (const effect of [...actor.effects]) {
    if (!isEnabled && !alwaysExpires(effect)) continue;
    try {
      await endTurnForEffect(effect, token);
    } catch (error) {
      // One failed status shouldn't stop the remaining ones
      console.error(
        "Lancer Tech Attack Automation | Expiring a status failed:",
        error,
      );
      ui.notifications.warn(
        localize("applyStatuses.expireFailed", {
          status: effect.name,
          name: actor.name,
        }),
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

    const id = options[MODULE_ID]?.endedCombatantId;
    const combatant = combat.combatants.get(id);
    if (combatant?.actor) await endTurn(combatant);
  });
}
