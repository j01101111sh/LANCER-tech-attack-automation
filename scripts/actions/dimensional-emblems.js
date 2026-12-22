import { createArea, findAreas, getAreaData, hasEntered } from "../areas.js";
import {
  addCardFlags,
  canUseCardButtons,
  createButton,
  createSection,
  getHitTargetUuids,
  refreshCard,
  runButton,
} from "../chat-cards.js";
import { rollDamage } from "../damage-rolls.js";
import { localize, localizeNotification } from "../i18n.js";
import { isCorrection } from "../movement.js";
import {
  chooseSpace,
  findTokensIn,
  getRange,
  getSpaces,
  isOnScene,
  listSpaces,
  overlaps,
} from "../placement.js";
import { MODULE_ID, SCENE_END, isAutomationEnabled } from "../settings.js";
import { isCharacter } from "../tokens.js";
import { getInvadeKey } from "./invades.js";

const KEY = "dimensionalEmblems";
const PLACE_QUERY = `${MODULE_ID}.placeEmblems`;
const DELETE_QUERY = `${MODULE_ID}.deleteEmblem`;
const QUERY_TIMEOUT = 10_000;
const COUNT = 3;
const HEAT = 2;
const COLOR = "#aa55ff";

/**
 * The flags on the attack's card:
 *
 * - `emblems`: Empty on a hit, and later the UUIDs of the regions.
 * - `emblemSpaces`: The spaces that the attacker chose.
 */

const getTitle = () => localize("settings.dimensionalEmblems.name");
const getEmblems = (message) => message.getFlag(MODULE_ID, "emblems");

/** Adds the buttons of Dimensional Emblems to the card that is printed next. */
export function offerEmblems(state) {
  if (getInvadeKey(state) === KEY && isAutomationEnabled(KEY))
    addCardFlags(state.actor, { emblems: [] });
}

/**
 * Whether some constructs can be placed in some spaces without being adjacent to each
 * other.
 */
function fits(grid, spaces, count) {
  if (count === 0) return true;
  return spaces.some((space) =>
    fits(grid, withoutAdjacent(grid, spaces, space), count - 1),
  );
}

function withoutAdjacent(grid, spaces, chosen) {
  return spaces.filter((space) => getRange(grid, [space], [chosen]) > 1);
}

/** Lets the attacker choose the spaces one after the other. Null if they cancel. */
async function chooseSpaces(target) {
  const { grid } = target.parent;
  const occupied = getSpaces(target);
  let candidates = listSpaces(grid, occupied, 1).filter(
    (space) =>
      !overlaps([space], occupied) &&
      isOnScene(target.parent, [space]) &&
      findTokensIn(target.parent, [space]).length === 0,
  );
  // There may be no room for all of them
  let remaining = COUNT;
  while (!fits(grid, candidates, remaining)) remaining -= 1;

  const chosen = [];
  while (remaining > 0) {
    remaining -= 1;
    // Don't let the first ones take up the room for the others
    const allowed = candidates.filter((space) =>
      fits(grid, withoutAdjacent(grid, candidates, space), remaining),
    );
    const space = await chooseSpace(grid, allowed, chosen);
    if (!space) return null;
    chosen.push(space);
    candidates = withoutAdjacent(grid, candidates, space);
  }
  return chosen;
}

/** Creates the constructs that were chosen on a card. Only for GMs. */
async function placeEmblems(message) {
  const spaces = message.getFlag(MODULE_ID, "emblemSpaces");
  if (!spaces || getEmblems(message)?.length !== 0) return [];
  const target = await fromUuid(getHitTargetUuids(message)[0]);
  if (!target) return [{ key: "tokenMoves.tokenGone" }];

  const attackerUuid = message.getFlag("lancer", "attackData.attackerUuid");
  for (const region of findAreas(KEY))
    if (getAreaData(region).attackerUuid === attackerUuid)
      await region.delete();

  const emblems = [];
  for (const space of spaces) {
    const region = await createArea(target.parent, [space], {
      name: getTitle(),
      color: COLOR,
      data: { key: KEY, attackerUuid, messageId: message.id },
    });
    emblems.push(region.uuid);
  }
  await message.setFlag(MODULE_ID, "emblems", emblems);
  return [];
}

async function chooseAndPlace(message) {
  const target = fromUuidSync(getHitTargetUuids(message)[0]);
  if (!target?.object) return [{ key: "notifications.targetNotOnScene" }];
  if (target.parent.grid.isGridless)
    return [{ key: "dimensionalEmblems.gridNeeded" }];
  const gm = game.users.activeGM;
  if (!gm) return [{ key: "dimensionalEmblems.gmNeeded" }];

  const spaces = await chooseSpaces(target);
  if (!spaces) return [];
  if (spaces.length === 0) return [{ key: "dimensionalEmblems.noRoom" }];
  await message.setFlag(MODULE_ID, "emblemSpaces", spaces);
  if (game.user.isGM) return placeEmblems(message);
  return gm.query(
    PLACE_QUERY,
    { messageId: message.id },
    { timeout: QUERY_TIMEOUT },
  );
}

/** Deletes one of a card's constructs. Only for GMs. */
async function deleteEmblem(message, index) {
  const region = await fromUuid(getEmblems(message)?.[index]);
  if (region && getAreaData(region)?.messageId === message.id)
    await region.delete();
  return [];
}

async function requestDelete(message, index) {
  if (game.user.isGM) return deleteEmblem(message, index);
  const gm = game.users.activeGM;
  if (!gm) return [{ key: "dimensionalEmblems.gmNeeded" }];
  return gm.query(
    DELETE_QUERY,
    { messageId: message.id, index },
    { timeout: QUERY_TIMEOUT },
  );
}

/** Rolls the heat for the constructs that a character passed through, and removes them. */
async function triggerEmblems(token, movement) {
  const entered = findAreas(KEY, [token.parent]).filter((region) =>
    hasEntered(token, movement, region),
  );
  if (entered.length === 0) return;

  const { attackerUuid } = getAreaData(entered[0]);
  for (const region of entered) await region.delete();
  const heat = entered.length * HEAT;
  if (!token.object) {
    // Lancer needs the token on the canvas for its damage card
    ui.notifications.warn(
      localizeNotification(getTitle(), {
        key: "dimensionalEmblems.addByHand",
        data: { name: token.name, heat },
      }),
    );
    return;
  }
  const attacker = await fromUuid(attackerUuid);
  await rollDamage(attacker ?? token.actor, {
    title: localize("damage.title", { name: getTitle() }),
    hit_results: [{ target: token.object, total: "10", hit: true }],
    damage: [{ type: "Heat", val: `${heat}` }],
  });
}

function createEmblemRow(message, uuid, index) {
  const row = document.createElement("div");
  row.className = "emblem-row";
  const number = index + 1;
  if (!fromUuidSync(uuid)) {
    row.append(localize("dimensionalEmblems.gone", { number }));
    return row;
  }
  row.append(
    createButton(
      "delete-emblem-btn",
      "fa-trash",
      localize("dimensionalEmblems.delete", { number }),
      (event) =>
        runButton(event, getTitle(), () => requestDelete(message, index)),
    ),
  );
  return row;
}

function addEmblemButtons(message, html) {
  const emblems = getEmblems(message);
  if (!emblems || !canUseCardButtons(message)) return;
  if (getHitTargetUuids(message).length === 0) return;

  const section = createSection("emblems-container");
  if (emblems.length === 0)
    section.append(
      createButton(
        "place-emblems-btn",
        "fa-location-dot",
        localize("dimensionalEmblems.button"),
        (event) => runButton(event, getTitle(), () => chooseAndPlace(message)),
      ),
    );
  else
    section.append(
      ...emblems.map((uuid, index) => createEmblemRow(message, uuid, index)),
    );
  html.querySelector(".message-content")?.append(section);
}

export function initDimensionalEmblemHooks() {
  // These only name a message, whose flags say what to create or delete
  const withMessage =
    (action) =>
    async ({ messageId, index }) => {
      const message = game.messages.get(messageId);
      return message
        ? action(message, index)
        : [{ key: "notifications.messageGone" }];
    };
  CONFIG.queries[PLACE_QUERY] = withMessage(placeEmblems);
  CONFIG.queries[DELETE_QUERY] = withMessage(deleteEmblem);

  Hooks.on("renderChatMessageHTML", addEmblemButtons);
  // They can also disappear without the card's buttons
  Hooks.on("deleteRegion", async (region) => {
    const { key, messageId } = getAreaData(region) ?? {};
    if (key === KEY) await refreshCard(messageId);
  });
  Hooks.on("moveToken", async (token, movement, operation) => {
    // Only one client should do this, and only GMs can delete regions
    if (!game.users.activeGM?.isSelf) return;
    if (!token.actor || !isCharacter(token.actor)) return;
    if (isCorrection(movement, operation)) return;
    try {
      await triggerEmblems(token, movement);
    } catch (error) {
      console.error(
        "Lancer Tech Attack Automation | Dimensional Emblems failed:",
        error,
      );
    }
  });
  Hooks.on(SCENE_END, async () => {
    for (const region of findAreas(KEY)) await region.delete();
  });
}
