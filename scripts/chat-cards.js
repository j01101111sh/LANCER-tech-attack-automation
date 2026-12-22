import { localizeNotification } from "./i18n.js";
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

/**
 * Finds the actor that a card is about. Unlinked tokens have an actor of their own,
 * which Lancer's cards only identify by the token's ID.
 */
export function getCardActor(message) {
  const { actor, token } = message.speaker ?? {};
  const document =
    token && game.scenes.map((s) => s.tokens.get(token)).find((t) => t?.actor);
  return document?.actor ?? game.actors.get(actor);
}

/** Finds the tokens that an attack hit. Lancer saves the results on its card. */
export function getHitTargetUuids(message) {
  const targets = message.getFlag("lancer", "attackData.targets") ?? [];
  return targets.filter((t) => t.hit).map((t) => t.uuid);
}

/** Creates a part of a card that is separated from what is above it. */
export function createSection(className) {
  const section = document.createElement("div");
  section.className = `lancer ${className}`;
  section.style.cssText =
    "margin-top: 5px; border-top: 1px solid var(--color-border-dark); padding-top: 5px;";
  return section;
}

/** Creates a button for a card. The label is added as text. */
export function createButton(className, icon, label, onClick) {
  const button = document.createElement("button");
  button.className = `${className} flow-button lancer-button`;
  button.innerHTML = `<i class="fas ${icon}"></i> `;
  button.append(label);
  button.addEventListener("click", onClick);
  return button;
}

/**
 * Renders a message again if it is shown. Foundry only does that by itself when the
 * message changes, and not when something else that it shows does.
 */
export async function refreshCard(messageId) {
  const message = game.messages.get(messageId);
  if (message && document.querySelector(`[data-message-id="${messageId}"]`))
    await ui.chat.updateMessage(message);
}

/**
 * Runs a button's action once at a time, and shows its warnings.
 * @param {string} title - The translated start of each notification.
 * @param {Function} action - Returns a promise of the warnings to show, as
 * `Text` objects.
 */
export async function runButton(event, title, action) {
  event.preventDefault();
  const button = event.currentTarget;
  if (button.disabled) return;
  button.disabled = true;

  try {
    for (const warning of await action())
      ui.notifications.warn(localizeNotification(title, warning));
  } catch (error) {
    console.error(`Lancer Tech Attack Automation | ${title} failed:`, error);
    ui.notifications.error(
      localizeNotification(title, { key: "notifications.error" }),
    );
  } finally {
    // If it worked, the message has been rendered again with new buttons. This
    // is for when it didn't.
    button.disabled = false;
  }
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
