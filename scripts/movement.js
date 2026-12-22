import { MODULE_ID } from "./settings.js";

/**
 * Marks the moves that this module makes, in the options of Foundry's update. The
 * second is for those that only fix a position, which isn't movement in the game.
 */
export const INVOLUNTARY = { involuntary: true };
export const CORRECTION = { involuntary: true, isCorrection: true };

/**
 * The movement actions to use for the ways that this module moves tokens, best first.
 * Some are Lancer's own, which older versions may not have.
 *
 * - `teleport`: Being teleported. The spaces in between don't matter.
 * - `forced`: Being pulled or pushed. Foundry doesn't look at the spaces in between, so
 *   each one has to be a waypoint.
 * - `correction`: Fixing a position, which isn't movement in the game.
 */
const ACTIONS = {
  teleport: ["teleport", "blink"],
  forced: ["forced", "displace"],
  correction: ["displace"],
};

/** Finds the movement action for one of the ways in `ACTIONS`. */
export function getMovementAction(way) {
  return ACTIONS[way].find((name) => name in CONFIG.Token.movement.actions);
}

/**
 * The movement actions for being moved by something else. The first is Lancer's, and
 * the other is Foundry's own.
 */
const INVOLUNTARY_ACTIONS = ["forced", "displace"];

/** The ways to change a token's position that aren't movement in the game. */
const CORRECTIONS = ["undo", "config"];

/**
 * Whether a token's position was only fixed, so its character didn't move in the game.
 * Being moved by something else isn't a correction.
 */
export function isCorrection({ method, passed }, operation) {
  if (CORRECTIONS.includes(method)) return true;
  const options = operation[MODULE_ID];
  if (options) return !!options.isCorrection;
  return passed.waypoints.every(({ action }) => action === "displace");
}

/**
 * Counts the spaces that a token may have moved voluntarily. Foundry can't tell if a
 * token was dragged because its character was pushed, so this includes that.
 * @param {object} movement - The movement from Foundry's `moveToken` hook.
 * @param {object} operation - The update from the same hook.
 */
export function countVoluntarySpaces({ method, passed }, operation) {
  if (operation[MODULE_ID]?.involuntary) return 0;
  if (CORRECTIONS.includes(method)) return 0;
  const waypoints = passed.waypoints.filter(
    ({ action, intermediate }) =>
      !intermediate && !INVOLUNTARY_ACTIONS.includes(action),
  );
  if (waypoints.length === 0) return 0;

  // Foundry doesn't measure teleports. In Lancer, each counts as one space.
  const teleports = waypoints.filter(
    ({ action }) => CONFIG.Token.movement.actions[action]?.teleport,
  );
  return passed.spaces + teleports.length;
}
