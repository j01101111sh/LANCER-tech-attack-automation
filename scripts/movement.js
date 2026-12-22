/**
 * The movement actions for being moved by something else. The first is Lancer's, and
 * the other is Foundry's own.
 */
const INVOLUNTARY_ACTIONS = ["forced", "displace"];

/** The ways to change a token's position that aren't movement in the game. */
const CORRECTIONS = ["undo", "config"];

/**
 * Counts the spaces that a token may have moved voluntarily. Foundry can't tell if a
 * token was dragged because its character was pushed, so this includes that.
 * @param {object} movement - The movement from Foundry's `moveToken` hook.
 */
export function countVoluntarySpaces({ method, passed }) {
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
