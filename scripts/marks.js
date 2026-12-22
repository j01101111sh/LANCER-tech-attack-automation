import { localize } from "./i18n.js";
import { MODULE_ID } from "./settings.js";

/** The flag on an active effect that this module added for an invade. */
const MARK = "mark";

/**
 * The invades that put an effect of their own on the target, by their key in
 * `INVADES`. Lancer has no status for these.
 *
 * - `img`: The icon to show on the token, from Foundry's own icons.
 * - `description`: The key of the text that explains the effect.
 */
const MARKS = {
  shrikeCode: {
    img: "icons/svg/lightning.svg",
    description: "marks.shrikeCode",
  },
};

/** Whether an invade puts an effect of its own on the target. */
export function isMark(key) {
  return key in MARKS;
}

/** The name of the invade that a mark comes from. */
export function getMarkTitle(key) {
  return localize(`settings.${key}.name`);
}

/** Finds the mark that an invade left on an actor. */
export function findMark(actor, key) {
  return [...actor.effects].find(
    (effect) =>
      !effect.disabled && effect.getFlag(MODULE_ID, MARK)?.key === key,
  );
}

/**
 * Puts the mark of an invade on an actor. An older mark of the same invade is
 * replaced, because they don't add up. The current user must own the actor.
 * @param {Actor} actor - The target of the invade.
 * @param {string} key - The invade's key.
 * @param {ChatMessage} message - The card of the attack.
 * @returns {Promise<ActiveEffect>}
 */
export async function createMark(actor, key, message) {
  const { img, description } = MARKS[key];
  const attackerName =
    message.speaker.alias || game.actors.get(message.speaker.actor)?.name;
  await findMark(actor, key)?.delete();
  const [mark] = await actor.createEmbeddedDocuments("ActiveEffect", [
    {
      name: localize("marks.name", {
        invade: getMarkTitle(key),
        name: attackerName,
      }),
      img,
      description: `<p>${localize(description)}</p>`,
      // Foundry only shows the icon on the token if the effect has a status
      statuses: [`${MODULE_ID}.${key}`],
      flags: { [MODULE_ID]: { [MARK]: { key } } },
    },
  ]);
  return mark;
}
