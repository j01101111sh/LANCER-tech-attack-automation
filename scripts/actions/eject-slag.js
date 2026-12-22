import {
  createArea,
  findAreas,
  getAreaData,
  onAreaEntered,
  updateAreaData,
} from "../areas.js";
import {
  addCardFlags,
  createButton,
  createSection,
  getHitTargetUuids,
  refreshCard,
  runButton,
} from "../chat-cards.js";
import { rollDamage } from "../damage-rolls.js";
import { localize, localizeNotification } from "../i18n.js";
import { getSpaces, isOnScene, listSpaces, overlaps } from "../placement.js";
import { postPrompt, registerPrompt } from "../prompts.js";
import { createSaveFlags } from "../saves.js";
import { MODULE_ID, SCENE_END, isAutomationEnabled } from "../settings.js";
import { countTurns } from "../status-expiry.js";
import { isCharacter } from "../tokens.js";
import { onTurnEnd, onTurnStart } from "../turns.js";
import { getInvadeKey } from "./invades.js";

const KEY = "ejectSlag";
const PROMPT = "ejectSlag";
const BURST = 2;
const COLOR = "#ff6622";

/** What Foundry charges for each space of difficult terrain, by movement action. */
const DIFFICULTIES = { walk: 2, crawl: 2, climb: 2, swim: 2 };

/**
 * The flags on the attack's card:
 *
 * - `ejectSlag`: Set on every card of this invade.
 * - `slagArea`: The UUID of the region, once it was drawn.
 */

const getTitle = () => localize("settings.ejectSlag.name");

/** Lets the card that is printed next draw the area of Eject Slag. */
export function offerSlag(state) {
  if (getInvadeKey(state) === KEY && isAutomationEnabled(KEY))
    addCardFlags(state.actor, { [KEY]: true });
}

/** Whether an attack should have an area, and none was drawn yet. */
function needsArea(message) {
  return (
    !!message.getFlag(MODULE_ID, KEY) &&
    !message.getFlag(MODULE_ID, "slagArea") &&
    getHitTargetUuids(message).length > 0
  );
}

/**
 * Draws the area around the target of an attack. It stays there if the target moves.
 * Only for GMs.
 * @returns {Promise<Text[]>} Warnings for the user.
 */
async function drawArea(message) {
  if (!needsArea(message)) return [];
  const target = await fromUuid(getHitTargetUuids(message)[0]);
  if (!target) return [{ key: "tokenMoves.tokenGone" }];
  const { parent: scene } = target;
  if (scene.grid.isGridless) return [{ key: "ejectSlag.gridNeeded" }];

  const occupied = getSpaces(target);
  const spaces = listSpaces(scene.grid, occupied, BURST).filter(
    (space) => !overlaps([space], occupied) && isOnScene(scene, [space]),
  );
  const attackerUuid = message.getFlag("lancer", "attackData.attackerUuid");
  const attacker = await fromUuid(attackerUuid);
  const region = await createArea(scene, spaces, {
    name: getTitle(),
    color: COLOR,
    data: {
      key: KEY,
      attackerUuid,
      messageId: message.id,
      saveTarget: attacker?.system.save ?? 10,
      // How many more of the attacker's turns have to end
      turnsLeft: attacker ? countTurns(attacker) : 1,
      // The round in which each token last entered, by ID
      entered: {},
    },
    behaviors:
      "modifyMovementCost" in CONFIG.RegionBehavior.dataModels
        ? [
            {
              type: "modifyMovementCost",
              name: getTitle(),
              system: { difficulties: DIFFICULTIES },
            },
          ]
        : [],
  });
  await message.setFlag(MODULE_ID, "slagArea", region.uuid);
  return [];
}

async function drawOnHit(message) {
  // Only GMs can add regions. Without one, the GM can use the card's button later.
  if (!game.users.activeGM?.isSelf || !needsArea(message)) return;
  try {
    for (const warning of await drawArea(message))
      ui.notifications.warn(localizeNotification(getTitle(), warning));
  } catch (error) {
    console.error("Lancer Tech Attack Automation | Eject Slag failed:", error);
    ui.notifications.error(
      localizeNotification(getTitle(), { key: "notifications.error" }),
    );
  }
}

/** Asks a character in the area for its save. */
async function askForSave(token, region) {
  const { saveTarget } = getAreaData(region);
  await postPrompt(PROMPT, {
    token,
    texts: [{ key: "ejectSlag.question", data: { name: token.name } }],
    data: {},
    // Without the buttons, the save can still be rolled by hand
    flags: isAutomationEnabled("rollSaves")
      ? createSaveFlags(KEY, token, saveTarget)
      : {},
  });
}

/**
 * Prints Lancer's damage card for a character that failed its save. See `SAVES` in
 * `scripts/saves.js`.
 */
export async function rollSlagDamage(message, { uuid }) {
  const token = await fromUuid(uuid);
  if (!token?.object)
    return [{ key: "ejectSlag.addByHand", data: { name: token?.name ?? "" } }];
  await rollDamage(token.actor, {
    title: localize("damage.title", { name: getTitle() }),
    hit_results: [{ target: token.object, total: "10", hit: true }],
    damage: [
      { type: "Heat", val: "2" },
      { type: "Burn", val: "1" },
    ],
  });
  return [];
}

/** Identifies the current round of a token's combat. Null outside of combat. */
function getRound(token) {
  const combats = game.combats.filter(({ started }) => started);
  const combat =
    combats.find(({ combatants }) =>
      [...combatants.values()].some((c) => c.token?.id === token.id),
    ) ?? combats[0];
  return combat ? `${combat.id}.${combat.round}` : null;
}

/** Asks for the save when a character enters for the first time in a round. */
async function enterAreas(token, regions) {
  const round = getRound(token);
  for (const region of regions) {
    const { entered } = getAreaData(region);
    if (round && entered[token.id] === round) continue;
    if (round)
      await updateAreaData(region, {
        entered: { ...entered, [token.id]: round },
      });
    await askForSave(token, region);
  }
}

/** Asks for the save when a character starts its turn in the area. */
async function startTurn({ token, actor }) {
  if (!token || !isCharacter(actor)) return;
  for (const region of findAreas(KEY, [token.parent]))
    if (token.testInsideRegion(region)) await askForSave(token, region);
}

/** Removes the areas that end with a turn of their attacker. */
async function endTurn({ actor }) {
  for (const region of findAreas(KEY)) {
    const { attackerUuid, turnsLeft } = getAreaData(region);
    if (attackerUuid !== actor.uuid) continue;
    if (turnsLeft <= 1) await region.delete();
    else await updateAreaData(region, { turnsLeft: turnsLeft - 1 });
  }
}

/** Shows the GM a button to draw the area if that failed, or to remove it. */
function addSlagButton(message, html) {
  if (!game.user.isGM || !message.getFlag(MODULE_ID, KEY)) return;
  const region = fromUuidSync(message.getFlag(MODULE_ID, "slagArea") ?? "");
  if (!region && !needsArea(message)) return;

  const section = createSection("eject-slag-container");
  section.append(
    region
      ? createButton(
          "remove-slag-btn",
          "fa-trash",
          localize("ejectSlag.remove"),
          (event) =>
            runButton(event, getTitle(), async () => {
              await region.delete();
              return [];
            }),
        )
      : createButton(
          "draw-slag-btn",
          "fa-burst",
          localize("ejectSlag.draw"),
          (event) => runButton(event, getTitle(), () => drawArea(message)),
        ),
  );
  html.querySelector(".message-content")?.append(section);
}

export function initEjectSlagHooks() {
  // The buttons for the save come from `scripts/saves.js`
  registerPrompt(PROMPT, {
    canAnswer: () => false,
    getTitle,
    getAnswers: () => [],
  });

  Hooks.on("createChatMessage", drawOnHit);
  Hooks.on("renderChatMessageHTML", addSlagButton);
  Hooks.on("deleteRegion", async (region) => {
    const { key, messageId } = getAreaData(region) ?? {};
    if (key === KEY) await refreshCard(messageId);
  });
  onAreaEntered(KEY, enterAreas);
  onTurnStart(startTurn);
  onTurnEnd(endTurn);
  Hooks.on(SCENE_END, async () => {
    for (const region of findAreas(KEY)) await region.delete();
  });
}
