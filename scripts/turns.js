import { MODULE_ID } from "./settings.js";

/**
 * Calls a function on the GM's client whenever a combatant's turn has ended.
 * @param {Function} callback - Gets the combatant.
 */
export function onTurnEnd(callback) {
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
    if (combatant?.actor) await callback(combatant);
  });
}

/**
 * Calls a function on the GM's client whenever a combatant's turn has started.
 * @param {Function} callback - Gets the combatant.
 */
export function onTurnStart(callback) {
  Hooks.on("updateCombat", async (combat, changes, options) => {
    if (!game.users.activeGM?.isSelf) return;
    // Lancer has no combatant between turns
    if (!combat.started || !("turn" in changes) || options.direction < 0)
      return;
    if (combat.combatant?.actor) await callback(combat.combatant);
  });
}
