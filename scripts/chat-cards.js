/**
 * Whether the current user may use this module's buttons on an attack's chat
 * card. They must own the attacker, and be able to update the message so the
 * button's use can be saved. GMs can always do both.
 */
export function canUseCardButtons(message) {
  const attacker = game.actors.get(message.speaker?.actor);
  return !!attacker?.isOwner && message.canUserModify(game.user, "update");
}
