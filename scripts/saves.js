import { rollSlagDamage } from "./actions/eject-slag.js";
import {
  addCardFlags,
  canUseCardButtons,
  createButton,
  createSection,
  getHitTargetUuids,
  runButton,
} from "./chat-cards.js";
import { localize } from "./i18n.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";
import { getStatName, rollStat } from "./stat-rolls.js";
import {
  areHostile,
  findNearbyTokens,
  getAttackerDisposition,
  isCharacter,
  pickTokens,
} from "./tokens.js";

const RECORD_QUERY = `${MODULE_ID}.recordSave`;
const QUERY_TIMEOUT = 10_000;

/**
 * The invades that characters can save against, by their key in `INVADES`.
 *
 * - `title`: The key of the invade's name, for windows, rolls and notifications.
 * - `stat`: The stat to save with, as in `scripts/stat-rolls.js`.
 * - `burst`: Set if the attacker chooses who has to save, among the characters
 *   this many spaces from the target. Otherwise, the targets that were hit do.
 * - `isLater`: Set if the save isn't made when the attack hits. Messages with the
 *   flags from `createSaveFlags` ask for it instead of the attack's card.
 * - `onFail`: What to do right after a failed save, on the client that saves the
 *   result. Gets the message and who failed, and returns warnings for the user.
 */
const SAVES = {
  logicBomb: { title: "settings.logicBomb.name", stat: "sys", burst: 2 },
  smite: { title: "settings.smite.name", stat: "sys" },
  ejectSlag: {
    title: "settings.ejectSlag.name",
    stat: "eng",
    isLater: true,
    onFail: rollSlagDamage,
  },
};

/** Whether characters can save against an invade. */
export function allowsSave(key) {
  return key in SAVES;
}

/**
 * The flags on an attack card with saves:
 *
 * - `save`: The invade's key and the attacker's save target.
 * - `savers`: Who has to save. Missing until the attacker has chosen them.
 * - `saveResults`: Whether each of them succeeded, by token ID.
 */
function createSaver(token) {
  return {
    id: token.id,
    uuid: token.uuid,
    actorUuid: token.actor.uuid,
    name: token.name,
  };
}

/** Adds the saves to the card that is about to be printed, if the attack hit. */
export function offerSaves({ actor, data }, key) {
  if (!allowsSave(key) || SAVES[key].isLater) return;
  if (!isAutomationEnabled("rollSaves")) return;
  const hits = data.hit_results.filter((result) => result.hit);
  if (hits.length === 0) return;

  const flags = { save: { key, target: actor.system.save } };
  if (!SAVES[key].burst)
    flags.savers = hits.map(({ target }) => createSaver(target.document));
  addCardFlags(actor, flags);
}

/** Creates the flags for another message that asks one character for a save. */
export function createSaveFlags(key, token, target) {
  return { save: { key, target }, savers: [createSaver(token)] };
}

/** Whether an attack's card asks for saves. */
export function hasSaves(message) {
  return !!message.getFlag(MODULE_ID, "save");
}

const getSavers = (message) => message.getFlag(MODULE_ID, "savers") ?? [];
const getResults = (message) => message.getFlag(MODULE_ID, "saveResults") ?? {};

/**
 * Finds the characters that failed their save against an attack.
 * @returns {{id: string, uuid: string, actorUuid: string, name: string}[]}
 */
export function getFailedSavers(message) {
  const results = getResults(message);
  return getSavers(message).filter(({ id }) => results[id] === false);
}

/**
 * Lets the attacker choose who has to save. The target and hostile characters
 * are preselected.
 * @returns {Promise<Text[]>} Warnings for the user who clicked the button.
 */
async function chooseSavers(message) {
  const { title, burst } = SAVES[message.getFlag(MODULE_ID, "save").key];
  // Ranges can only be measured between tokens on the scene that is shown
  const targets = getHitTargetUuids(message)
    .map((uuid) => fromUuidSync(uuid))
    .filter((target) => target?.object);
  if (targets.length === 0) return [{ key: "notifications.targetNotOnScene" }];

  const disposition = getAttackerDisposition(
    game.actors.get(message.speaker.actor),
  );
  const tokens = await pickTokens(findNearbyTokens(targets, burst), {
    title: localize("saves.windowTitle", { invade: localize(title) }),
    hint: localize("saves.windowHint"),
    ok: { label: localize("saves.confirm"), icon: "fas fa-shield-halved" },
    isPreselected: ({ token, isTarget }) =>
      isTarget ||
      (isCharacter(token.actor) &&
        areHostile(disposition, token.document.disposition)),
  });
  if (!tokens?.length) return [];

  // Someone could have chosen and rolled while the window was open
  if (Object.keys(getResults(message)).length > 0)
    return [{ key: "saves.listLocked" }];
  await message.setFlag(
    MODULE_ID,
    "savers",
    tokens.map((token) => createSaver(token.document)),
  );
  return [];
}

/** Saves a result on the attack's card. The current user must be able to edit it. */
async function recordSave(message, id, succeeded) {
  if (id in getResults(message)) return [{ key: "saves.alreadyRolled" }];
  const saver = getSavers(message).find((entry) => entry.id === id);
  if (!saver) return [{ key: "saves.notNeeded" }];

  // Foundry merges this with the results of the other characters
  await message.setFlag(MODULE_ID, "saveResults", { [id]: succeeded });
  if (succeeded) return [];
  const { key } = message.getFlag(MODULE_ID, "save");
  return (await SAVES[key].onFail?.(message, saver)) ?? [];
}

/**
 * Rolls a character's save, and saves the result on the attack's card. If the
 * user can't edit that card, the GM's client does.
 * @returns {Promise<Text[]>} Warnings for the user who clicked the button.
 */
async function rollSave(message, { id, uuid }) {
  const { key, target } = message.getFlag(MODULE_ID, "save");
  const { title, stat } = SAVES[key];
  const token = await fromUuid(uuid);
  if (!token?.actor) return [{ key: "saves.characterGone" }];

  const canEdit = message.canUserModify(game.user, "update");
  if (!canEdit && !game.users.activeGM) return [{ key: "saves.gmNeeded" }];

  const total = await rollStat(token.actor, {
    title: localize(title),
    stat,
    isSave: true,
  });
  if (total === null) return [];
  const succeeded = total >= target;

  if (canEdit) return recordSave(message, id, succeeded);
  const gm = game.users.activeGM;
  if (!gm) return [{ key: "saves.notRecorded" }];
  return gm.query(
    RECORD_QUERY,
    { messageId: message.id, id, succeeded },
    { timeout: QUERY_TIMEOUT },
  );
}

/** Shows a character's result, or a button for whoever can roll its save. */
function createSaverRow(message, saver) {
  const { key, target } = message.getFlag(MODULE_ID, "save");
  const { title, stat } = SAVES[key];
  const row = document.createElement("div");
  row.className = "save-row";

  const succeeded = getResults(message)[saver.id];
  const text =
    { true: "saves.succeeded", false: "saves.failed" }[succeeded] ??
    "saves.pending";
  row.append(localize(text, { name: saver.name }));

  if (succeeded === undefined && fromUuidSync(saver.uuid)?.actor?.isOwner)
    row.append(
      createButton(
        "roll-save-btn",
        "fa-dice-d20",
        localize("saves.roll", { stat: getStatName(stat), target }),
        (event) =>
          runButton(event, localize(title), () => rollSave(message, saver)),
      ),
    );
  return row;
}

function addSaves(message, html) {
  if (!hasSaves(message)) return;
  const { title, burst } = SAVES[message.getFlag(MODULE_ID, "save").key];

  const container = createSection("saves-container");

  // The list can be corrected until someone rolls
  const hasResults = Object.keys(getResults(message)).length > 0;
  if (burst && !hasResults && canUseCardButtons(message))
    container.append(
      createButton(
        "choose-savers-btn",
        "fa-users",
        localize("saves.choose"),
        (event) =>
          runButton(event, localize(title), () => chooseSavers(message)),
      ),
    );
  for (const saver of getSavers(message))
    container.append(createSaverRow(message, saver));

  if (container.hasChildNodes())
    html.querySelector(".message-content")?.append(container);
}

export function initSaveHooks() {
  // Players can't edit other users' messages, so their clients send this query to
  // the GM's when they roll a save
  CONFIG.queries[RECORD_QUERY] = async ({ messageId, id, succeeded }) => {
    const message = game.messages.get(messageId);
    return message
      ? recordSave(message, id, succeeded === true)
      : [{ key: "notifications.messageGone" }];
  };

  Hooks.on("renderChatMessageHTML", addSaves);
}
