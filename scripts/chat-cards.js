import { MODULE_ID } from "./settings.js";

/**
 * This module's flags for the chat card that Lancer is about to print, with the
 * ID of the actor that the card is for.
 */
let nextCard = null;

/**
 * Whether the current user may use this module's buttons on an attack's chat
 * card. They must own the attacker, and be able to update the message so the
 * button's use can be saved. GMs can always do both.
 */
export function canUseCardButtons(message) {
  const attacker = game.actors.get(message.speaker?.actor);
  return !!attacker?.isOwner && message.canUserModify(game.user, "update");
}

/** Adds flags to the attack or damage card that is about to be printed. */
export function addCardFlags(actor, flags) {
  nextCard = { actorId: actor.id, flags: { ...nextCard?.flags, ...flags } };
}

/** Runs before and after a card is printed, so other cards don't get its flags. */
export function clearCardFlags() {
  nextCard = null;
}

export function initChatCardHooks() {
  Hooks.on("preCreateChatMessage", (message, data, options, userId) => {
    if (!nextCard || userId !== game.user.id) return;

    // Another message could be created while the card is being printed
    const isCard =
      message.getFlag("lancer", "attackData") ??
      message.getFlag("lancer", "damageData");
    if (!isCard || message.speaker?.actor !== nextCard.actorId) return;

    message.updateSource({ flags: { [MODULE_ID]: nextCard.flags } });
  });
}
