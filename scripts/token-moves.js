import { getInvadeKey } from "./actions/invades.js";
import { planBeckon } from "./actions/beckon.js";
import { planOphidianTrek } from "./actions/ophidian-trek.js";
import { planPuppetSystem } from "./actions/puppet-system.js";
import { planSummon } from "./actions/summon.js";
import {
  addCardFlags,
  canUseCardButtons,
  createButton,
  createSection,
  getHitTargetUuids,
  runButton,
} from "./chat-cards.js";
import { localize } from "./i18n.js";
import { INVOLUNTARY, getMovementAction } from "./movement.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";

const MOVE_QUERY = `${MODULE_ID}.moveTokens`;
const QUERY_TIMEOUT = 10_000;

/**
 * The invades that move tokens, by their key in `INVADES`.
 *
 * - `button`: The key of the button's text.
 * - `plan`: Asks the user where the tokens go. Gets the attack's card and the tokens
 *   that it hit. Returns the `moves`, or `warnings` for the user.
 */
const TOKEN_MOVES = {
  beckon: { button: "beckon.button", plan: planBeckon },
  ophidianTrek: { button: "ophidianTrek.button", plan: planOphidianTrek },
  summon: { button: "summon.button", plan: planSummon },
  puppetSystem: { button: "puppetSystem.button", plan: planPuppetSystem },
};

/**
 * Where a token goes. The action is one of those in `scripts/movement.js`.
 * @typedef {{uuid: string, action: string, waypoints: object[]}} Move
 */

/**
 * The flags on an attack card that moves tokens:
 *
 * - `tokenMove`: The invade's key.
 * - `plannedMoves`: The moves that the attacker confirmed.
 * - `movedFrom`: The positions before the moves. Missing until they are made, and
 *   after they are undone.
 */

/** IDs of the messages whose tokens this client is moving right now. */
const inProgress = new Set();

/** Adds the button of an invade that moves tokens to the card that is printed next. */
export function offerTokenMove(state) {
  const key = getInvadeKey(state);
  if (TOKEN_MOVES[key] && isAutomationEnabled(key))
    addCardFlags(state.actor, { tokenMove: key });
}

const getPosition = ({ uuid, x, y, elevation }) => ({ uuid, x, y, elevation });

/** Moves a token through some waypoints. Returns whether Foundry allowed it. */
async function moveToken(token, action, waypoints) {
  return token.move(
    waypoints.map((waypoint) => ({
      elevation: token.elevation,
      ...waypoint,
      action: getMovementAction(action),
    })),
    {
      // The user has confirmed the position, so walls don't stop the token
      constrainOptions: { ignoreWalls: true, ignoreCost: true },
      showRuler: false,
      [MODULE_ID]: INVOLUNTARY,
    },
  );
}

/** Makes the moves that are planned on a card. The user must own the tokens. */
async function makeMoves(message) {
  const moves = message.getFlag(MODULE_ID, "plannedMoves");
  if (!moves || message.getFlag(MODULE_ID, "movedFrom")) return [];
  if (inProgress.has(message.id)) return [];

  inProgress.add(message.id);
  try {
    const movedFrom = [];
    const warnings = [];
    for (const { uuid, action, waypoints } of moves) {
      const token = await fromUuid(uuid);
      if (!token) {
        warnings.push({ key: "tokenMoves.tokenGone" });
        continue;
      }
      const position = getPosition(token);
      try {
        if (!(await moveToken(token, action, waypoints)))
          throw new Error("Foundry didn't allow the move");
        movedFrom.push(position);
      } catch (error) {
        // One failed token shouldn't stop the remaining ones
        console.error("Lancer Tech Attack Automation | Move failed:", error);
        warnings.push({
          key: "tokenMoves.moveFailed",
          data: { name: token.name },
        });
      }
    }
    if (movedFrom.length > 0)
      await message.setFlag(MODULE_ID, "movedFrom", movedFrom);
    return warnings;
  } finally {
    inProgress.delete(message.id);
  }
}

/** Moves the tokens back to where they were. Only for GMs. */
async function undoMoves(message) {
  for (const { uuid, ...position } of message.getFlag(MODULE_ID, "movedFrom")) {
    const token = await fromUuid(uuid);
    if (token) await moveToken(token, "correction", [position]);
  }
  await message.unsetFlag(MODULE_ID, "movedFrom");
  return [];
}

/**
 * Makes moves on this client if the user owns every token. Otherwise, asks the GM's
 * client to do it.
 * @param {ChatMessage} message - The attack's card, which the user must own.
 * @param {Move[]} moves
 * @returns {Promise<Text[]>} Warnings for the user.
 */
async function requestMoves(message, moves) {
  await message.setFlag(MODULE_ID, "plannedMoves", moves);
  if (moves.every(({ uuid }) => fromUuidSync(uuid)?.isOwner))
    return makeMoves(message);

  const gm = game.users.activeGM;
  if (!gm) return [{ key: "tokenMoves.gmNeeded" }];
  return gm.query(
    MOVE_QUERY,
    { messageId: message.id },
    { timeout: QUERY_TIMEOUT },
  );
}

/** Lets the user plan an invade's moves, and makes them. */
async function planAndMove(message, key) {
  const targets = getHitTargetUuids(message)
    .map((uuid) => fromUuidSync(uuid))
    .filter((target) => target?.object);
  if (targets.length === 0) return [{ key: "notifications.targetNotOnScene" }];
  if (canvas.scene.grid.isGridless) return [{ key: "tokenMoves.gridNeeded" }];
  // Tell the user before they plan the move and roll for it
  if (!game.users.activeGM && !targets.every((target) => target.isOwner))
    return [{ key: "tokenMoves.gmNeeded" }];

  const { moves, warnings = [] } = await TOKEN_MOVES[key].plan(
    message,
    targets,
  );
  return moves?.length ? requestMoves(message, moves) : warnings;
}

function addMoveButtons(message, html) {
  const key = message.getFlag(MODULE_ID, "tokenMove");
  if (!TOKEN_MOVES[key] || !canUseCardButtons(message)) return;
  if (getHitTargetUuids(message).length === 0) return;

  const isMoved = !!message.getFlag(MODULE_ID, "movedFrom");
  const title = localize(`settings.${key}.name`);
  const button = createButton(
    "token-move-btn",
    isMoved ? "fa-check" : "fa-up-down-left-right",
    localize(isMoved ? "tokenMoves.moved" : TOKEN_MOVES[key].button),
    (event) => runButton(event, title, () => planAndMove(message, key)),
  );
  button.disabled = isMoved;
  const section = createSection("token-move-container");
  section.append(button);
  if (isMoved && game.user.isGM)
    section.append(
      createButton(
        "undo-move-btn",
        "fa-undo",
        localize("tokenMoves.undo"),
        (event) => runButton(event, title, () => undoMoves(message)),
      ),
    );
  html.querySelector(".message-content")?.append(section);
}

export function initTokenMoveHooks() {
  // Players usually can't move other tokens, so their clients send this query to the
  // GM's. It only names a message, whose flags say what to move where.
  CONFIG.queries[MOVE_QUERY] = async ({ messageId }) => {
    const message = game.messages.get(messageId);
    return message
      ? makeMoves(message)
      : [{ key: "notifications.messageGone" }];
  };

  Hooks.on("renderChatMessageHTML", addMoveButtons);
}
