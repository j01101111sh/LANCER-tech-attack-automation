import {
  chooseShackledSpace,
  hasSpaceChoice,
} from "./actions/celestial-shackles.js";
import { chooseMirageCharacter } from "./actions/mirage.js";
import { localize, localizeNotification } from "./i18n.js";
import { MODULE_ID, SCENE_END } from "./settings.js";
import { getAllActors } from "./tokens.js";

const REMOVE_QUERY = `${MODULE_ID}.removeMark`;
const QUERY_TIMEOUT = 10_000;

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
 * - `chooseLabel`: The key of the text on the button for that choice.
 * - `hasChoice`: Returns if there is anything to choose for an attack's card. Always
 *   true if left out.
 * - `lasts`: Set if it doesn't end with the target's next turn.
 * - `isUnique`: Set if each attacker can only have one marked target at a time.
 * - `endCheck`: Set if the target can end it with a check. It has the `stat` to roll,
 *   and the key of the button's text, which says what kind of `action` it takes. With
 *   `isSave`, it is a save against the attacker instead.
 * - `endsWithScene`: Set if it is removed when the scene in the story ends.
 * - `group`: Set if a character can only have one mark of this group at a time.
 * - `alwaysExpires`: Set if something happens when it ends with the target's turn, so
 *   it has to end even if the setting for expiring statuses is off.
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
    chooseLabel: "marks.choose",
  },
  stalkPrey: {
    img: "icons/svg/blind.svg",
    description: "marks.stalkPrey",
    lasts: true,
    isUnique: true,
  },
  banish: {
    img: "icons/svg/walk.svg",
    description: "marks.banish",
  },
  moltenPuncture: {
    img: "icons/svg/fire.svg",
    description: "marks.moltenPuncture",
  },
  jamCockpit: {
    img: "icons/svg/padlock.svg",
    description: "marks.jamCockpit",
    lasts: true,
    endCheck: { stat: "eng", action: "endChecks.fullAction" },
  },
  disableLifeSupport: {
    img: "icons/svg/degen.svg",
    description: "marks.disableLifeSupport",
    lasts: true,
    endCheck: { stat: "sys", action: "endChecks.quickAction" },
  },
  hackSlash: {
    img: "icons/svg/silenced.svg",
    description: "marks.hackSlash",
    lasts: true,
    endCheck: { stat: "sys", action: "endChecks.quickAction" },
  },
  celestialShackles: {
    img: "icons/svg/anchor.svg",
    description: "marks.celestialShackles",
    choose: chooseShackledSpace,
    chooseLabel: "celestialShackles.choose",
    hasChoice: hasSpaceChoice,
    lasts: true,
    endsWithScene: true,
    endCheck: {
      stat: "sys",
      action: "endChecks.quickActionSave",
      isSave: true,
    },
  },
  flawPlus: {
    img: "icons/svg/biohazard.svg",
    description: "marks.flawPlus",
    group: "purifyingCode",
    alwaysExpires: true,
  },
  flawMinus: {
    img: "icons/svg/biohazard.svg",
    description: "marks.flawMinus",
    group: "purifyingCode",
    alwaysExpires: true,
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
export function needsChoice(key, message) {
  const { choose, hasChoice } = MARKS[key];
  return !!choose && (hasChoice?.(message) ?? true);
}

/** The text on the button that applies a mark from an attack's card. */
export function getMarkLabel(key, message) {
  const label = needsChoice(key, message)
    ? MARKS[key].chooseLabel
    : "marks.apply";
  return localize(label, { invade: getMarkTitle(key) });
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

/** Whether a mark stays after the end of the target's next turn. */
export function isLasting(key) {
  return !!MARKS[key].lasts;
}

/** Whether an effect is a mark that has to end by itself, whatever the settings. */
export function alwaysExpires(effect) {
  return !!MARKS[getMarkData(effect)?.key]?.alwaysExpires;
}

/** Finds the check that ends an invade's mark, if it has one. */
export function getEndCheck(key) {
  return MARKS[key]?.endCheck;
}

/**
 * The data on a mark: the invade's `key`, the `attackerUuid`, the `messageId` of the
 * attack's card, and what the attacker chose for it.
 */
export function getMarkData(mark) {
  return mark.getFlag(MODULE_ID, MARK);
}

/** Finds the mark that an invade left on an actor. */
export function findMark(actor, key) {
  return [...actor.effects].find(
    (effect) => !effect.disabled && getMarkData(effect)?.key === key,
  );
}

const getAttackerUuid = (message) =>
  message.getFlag("lancer", "attackData.attackerUuid");

/** Saves more data on a mark. The current user must own its actor. */
export async function updateMarkData(mark, changes) {
  await mark.setFlag(MODULE_ID, MARK, { ...getMarkData(mark), ...changes });
}

/**
 * Finds the other actors whose mark ends when an attack marks a new target.
 * @param {string} key - The invade's key.
 * @param {ChatMessage} message - The card of the attack.
 * @returns {Actor[]}
 */
export function findReplacedActors(key, message) {
  if (!MARKS[key]?.isUnique) return [];
  const attackerUuid = getAttackerUuid(message);
  return getAllActors().filter((actor) => {
    const mark = findMark(actor, key);
    return mark && getMarkData(mark).attackerUuid === attackerUuid;
  });
}

/**
 * Removes the mark of an invade from an actor. If the current user doesn't own the
 * actor, the GM's client does it.
 */
export async function removeMark(actor, key) {
  if (actor.isOwner) {
    await findMark(actor, key)?.delete();
    return;
  }
  const gm = game.users.activeGM;
  if (gm)
    await gm.query(
      REMOVE_QUERY,
      { actorUuid: actor.uuid, key },
      { timeout: QUERY_TIMEOUT },
    );
  else
    ui.notifications.warn(
      localizeNotification(getMarkTitle(key), {
        key: "marks.removeByHand",
        data: { name: actor.name },
      }),
    );
}

/** Removes the marks that last for the scene. Only for GMs. */
async function removeSceneMarks() {
  for (const actor of getAllActors())
    for (const effect of [...actor.effects])
      if (MARKS[getMarkData(effect)?.key]?.endsWithScene) await effect.delete();
}

export function initMarkHooks() {
  Hooks.on(SCENE_END, removeSceneMarks);
  CONFIG.queries[REMOVE_QUERY] = async ({ actorUuid, key }) => {
    const actor = await fromUuid(actorUuid);
    if (actor) await findMark(actor, key)?.delete();
  };
}

/** Creates the description of a mark. Names are added as text and not as HTML. */
function describe(key, data) {
  const paragraph = document.createElement("p");
  paragraph.textContent = localize(key, data);
  return paragraph.outerHTML;
}

/**
 * Puts the mark of an invade on an actor. An older mark of the same invade or group is
 * replaced, because they don't add up. The current user must own the actor, and the
 * ones from `findReplacedActors`.
 * @param {Actor} actor - The target of the invade.
 * @param {string} key - The invade's key.
 * @param {ChatMessage} message - The card of the attack.
 * @returns {Promise<ActiveEffect>}
 */
export async function createMark(actor, key, message) {
  const { img, description, group } = MARKS[key];
  const data = message.getFlag(MODULE_ID, "markData") ?? {};
  const name =
    data.name ||
    message.speaker.alias ||
    game.actors.get(message.speaker.actor)?.name;
  const replaced = Object.keys(MARKS).filter(
    (other) => other === key || (group && MARKS[other].group === group),
  );
  for (const other of replaced) await findMark(actor, other)?.delete();
  for (const other of findReplacedActors(key, message))
    await findMark(other, key).delete();
  const [mark] = await actor.createEmbeddedDocuments("ActiveEffect", [
    {
      name: localize("marks.name", { invade: getMarkTitle(key), name }),
      img,
      description: describe(description, { name }),
      // Foundry only shows the icon on the token if the effect has a status
      statuses: [`${MODULE_ID}.${key}`],
      flags: {
        [MODULE_ID]: {
          [MARK]: {
            ...data,
            key,
            attackerUuid: getAttackerUuid(message),
            messageId: message.id,
          },
        },
      },
    },
  ]);
  return mark;
}
