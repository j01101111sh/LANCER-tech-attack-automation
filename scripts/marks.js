import { chooseMirageCharacter } from "./actions/mirage.js";
import { localize } from "./i18n.js";
import { MODULE_ID } from "./settings.js";

/** The flag on an active effect that this module added for an invade. */
const MARK = "mark";

/**
 * The invades that put an effect of their own on the target, by their key in
 * `INVADES`. Lancer has no status for these.
 *
 * - `img`: The icon to show on the token, from Foundry's own icons.
 * - `description`: The key of the text that explains the effect. It can use the
 *   data that the attacker chose.
 * - `choose`: Set if the attacker has to choose something before the target is
 *   marked. Returns `data` to save on the mark, with the `name` to show in its
 *   name instead of the attacker's.
 */
const MARKS = {
  shrikeCode: {
    img: "icons/svg/lightning.svg",
    description: "marks.shrikeCode",
  },
  mirage: {
    img: "icons/svg/invisible.svg",
    description: "marks.mirage",
    choose: chooseMirageCharacter,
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

/** Whether the attacker has to choose something before the target is marked. */
export function needsChoice(key) {
  return !!MARKS[key]?.choose;
}

/**
 * Lets the attacker make the choice for a mark, and saves it on the attack's card.
 * @returns {Promise<Text[]|null>} Warnings for the user, or null if it is chosen.
 */
export async function chooseMarkData(key, message) {
  const { data, warnings = [] } = await MARKS[key].choose(message);
  if (!data) return warnings;
  await message.setFlag(MODULE_ID, "markData", data);
  return null;
}

/** The data on a mark: the invade's `key`, and what the attacker chose for it. */
export function getMarkData(mark) {
  return mark.getFlag(MODULE_ID, MARK);
}

/** Finds the mark that an invade left on an actor. */
export function findMark(actor, key) {
  return [...actor.effects].find(
    (effect) => !effect.disabled && getMarkData(effect)?.key === key,
  );
}

/** Creates the description of a mark. Names are added as text and not as HTML. */
function describe(key, data) {
  const paragraph = document.createElement("p");
  paragraph.textContent = localize(key, data);
  return paragraph.outerHTML;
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
  const data = message.getFlag(MODULE_ID, "markData") ?? {};
  const name =
    data.name ||
    message.speaker.alias ||
    game.actors.get(message.speaker.actor)?.name;
  await findMark(actor, key)?.delete();
  const [mark] = await actor.createEmbeddedDocuments("ActiveEffect", [
    {
      name: localize("marks.name", { invade: getMarkTitle(key), name }),
      img,
      description: describe(description, { name }),
      // Foundry only shows the icon on the token if the effect has a status
      statuses: [`${MODULE_ID}.${key}`],
      flags: { [MODULE_ID]: { [MARK]: { ...data, key } } },
    },
  ]);
  return mark;
}
