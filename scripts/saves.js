import {
  addCardFlags,
  canUseCardButtons,
  getHitTargetUuids,
  runButton,
} from "./chat-cards.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";
import {
  areHostile,
  findNearbyTokens,
  getAttackerDisposition,
  isCharacter,
  pickTokens,
} from "./tokens.js";

const RECORD_QUERY = `${MODULE_ID}.recordSave`;
const QUERY_TIMEOUT = 10_000;

/** The stats that characters can save with, by their key in Lancer's data. */
const STAT_NAMES = {
  hull: "Hull",
  agi: "Agility",
  sys: "Systems",
  eng: "Engineering",
};

/**
 * The invades that characters can save against, by their key in `INVADES`.
 *
 * - `title`: The invade's name, for windows, rolls and notifications.
 * - `stat`: The stat to save with, a key of `STAT_NAMES`.
 * - `burst`: Set if the attacker chooses who has to save, among the characters
 *   this many spaces from the target. Otherwise, the targets that were hit do.
 */
const SAVES = {
  logicBomb: { title: "Logic Bomb", stat: "sys", burst: 2 },
  smite: { title: "Smite", stat: "sys" },
};

/** Lancer's stat roll. Set while Lancer initializes. */
let StatRollFlow = null;

export function registerSaveRolls(flows) {
  StatRollFlow = flows.get("StatRollFlow");
}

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
  if (!allowsSave(key) || !isAutomationEnabled("rollSaves")) return;
  const hits = data.hit_results.filter((result) => result.hit);
  if (hits.length === 0) return;

  const flags = { save: { key, target: actor.system.save } };
  if (!SAVES[key].burst)
    flags.savers = hits.map(({ target }) => createSaver(target.document));
  addCardFlags(actor, flags);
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
 * @returns {Promise<string[]>} Warnings for the user who clicked the button.
 */
async function chooseSavers(message) {
  const { title, burst } = SAVES[message.getFlag(MODULE_ID, "save").key];
  // Ranges can only be measured between tokens on the scene that is shown
  const targets = getHitTargetUuids(message)
    .map((uuid) => fromUuidSync(uuid))
    .filter((target) => target?.object);
  if (targets.length === 0) return ["The target isn't on the current scene."];

  const disposition = getAttackerDisposition(
    game.actors.get(message.speaker.actor),
  );
  const tokens = await pickTokens(findNearbyTokens(targets, burst), {
    title: `${title}: Characters in the Burst`,
    hint: "Choose who has to save. Elevation isn't checked.",
    ok: { label: "Ask for Saves", icon: "fas fa-shield-halved" },
    isPreselected: ({ token, isTarget }) =>
      isTarget ||
      (isCharacter(token.actor) &&
        areHostile(disposition, token.document.disposition)),
  });
  if (!tokens?.length) return [];

  // Someone could have chosen and rolled while the window was open
  if (Object.keys(getResults(message)).length > 0)
    return ["A character has already saved, so the list can't change."];
  await message.setFlag(
    MODULE_ID,
    "savers",
    tokens.map((token) => createSaver(token.document)),
  );
  return [];
}

/** Saves a result on the attack's card. The current user must be able to edit it. */
async function recordSave(message, id, succeeded) {
  if (id in getResults(message)) return ["This save was already rolled."];
  if (!getSavers(message).some((saver) => saver.id === id))
    return ["This character doesn't have to save anymore."];

  // Foundry merges this with the results of the other characters
  await message.setFlag(MODULE_ID, "saveResults", { [id]: succeeded });
  return [];
}

/**
 * Rolls a character's save, and saves the result on the attack's card. If the
 * user can't edit that card, the GM's client does.
 * @returns {Promise<string[]>} Warnings for the user who clicked the button.
 */
async function rollSave(message, { id, uuid }) {
  const { key, target } = message.getFlag(MODULE_ID, "save");
  const { title, stat } = SAVES[key];
  const token = await fromUuid(uuid);
  if (!token?.actor) return ["The character no longer exists."];

  const canEdit = message.canUserModify(game.user, "update");
  if (!canEdit && !game.users.activeGM)
    return ["A GM must be online to save the result."];

  const flow = new StatRollFlow(token.actor, {
    title: `${title} :: ${stat.toUpperCase()}`,
    path: `system.${stat}`,
  });
  // This is false if the user closes Lancer's window for the roll
  if (!(await flow.begin())) return [];
  const succeeded = flow.state.data.result.roll.total >= target;

  // Don't give away the result while Dice So Nice still shows the dice
  const card = game.dice3d && game.messages.contents.at(-1);
  if (card) await game.dice3d.waitFor3DAnimationByMessageID(card.id);

  if (canEdit) return recordSave(message, id, succeeded);
  const gm = game.users.activeGM;
  if (!gm) return ["The result wasn't saved, because no GM is online."];
  return gm.query(
    RECORD_QUERY,
    { messageId: message.id, id, succeeded },
    { timeout: QUERY_TIMEOUT },
  );
}

function createButton(className, icon, label, onClick) {
  const button = document.createElement("button");
  button.className = `${className} flow-button lancer-button`;
  button.innerHTML = `<i class="fas ${icon}"></i> `;
  button.append(label);
  button.addEventListener("click", onClick);
  return button;
}

/** Shows a character's result, or a button for whoever can roll its save. */
function createSaverRow(message, saver) {
  const { key, target } = message.getFlag(MODULE_ID, "save");
  const { title, stat } = SAVES[key];
  const row = document.createElement("div");
  row.className = "save-row";

  const succeeded = getResults(message)[saver.id];
  const state = { true: "Saved", false: "Failed" }[succeeded] ?? "Has to save";
  row.append(`${saver.name}: ${state}`);

  if (succeeded === undefined && fromUuidSync(saver.uuid)?.actor?.isOwner)
    row.append(
      createButton(
        "roll-save-btn",
        "fa-dice-d20",
        `Roll ${STAT_NAMES[stat]} Save (${target}+)`,
        (event) => runButton(event, title, () => rollSave(message, saver)),
      ),
    );
  return row;
}

function addSaves(message, html) {
  if (!hasSaves(message)) return;
  const { title, burst } = SAVES[message.getFlag(MODULE_ID, "save").key];

  const container = document.createElement("div");
  container.className = "lancer saves-container";
  container.style.cssText =
    "margin-top: 5px; border-top: 1px solid var(--color-border-dark); padding-top: 5px;";

  // The list can be corrected until someone rolls
  const hasResults = Object.keys(getResults(message)).length > 0;
  if (burst && !hasResults && canUseCardButtons(message))
    container.append(
      createButton(
        "choose-savers-btn",
        "fa-users",
        "Choose Who Has to Save",
        (event) => runButton(event, title, () => chooseSavers(message)),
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
      : ["The message no longer exists."];
  };

  Hooks.on("renderChatMessageHTML", addSaves);
}
