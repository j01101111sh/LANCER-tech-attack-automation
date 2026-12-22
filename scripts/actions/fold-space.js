import {
  addCardFlags,
  canUseCardButtons,
  createButton,
  createSection,
  getHitTargetUuids,
  runButton,
} from "../chat-cards.js";
import { localize } from "../i18n.js";
import { findTokensIn, getSpaces } from "../placement.js";
import { postPrompt, registerPrompt } from "../prompts.js";
import { MODULE_ID, SCENE_END, isAutomationEnabled } from "../settings.js";
import { onTurnStart } from "../turns.js";
import { getInvadeKey } from "./invades.js";

const HIDE_QUERY = `${MODULE_ID}.foldSpace`;
const QUERY_TIMEOUT = 10_000;
const SPACE_TAKEN = "foldSpaceTaken";

/**
 * The flag on a token that this invade hid, with the ID of the attack's card. Tokens
 * that the GM hid don't have it, so they aren't revealed.
 */
const HIDDEN_BY = "foldedBy";

/**
 * The flag on the attack's card. It is `ready` on a hit, `hidden` while the target is
 * gone, and `returned` once its turn has started.
 */
const STATE = "foldSpace";

const getTitle = () => localize("settings.foldSpace.name");

/** Adds the button of Fold Space to the card that is about to be printed. */
export function offerFoldSpace(state) {
  if (getInvadeKey(state) === "foldSpace" && isAutomationEnabled("foldSpace"))
    addCardFlags(state.actor, { [STATE]: "ready" });
}

/** Hides the target of an attack. Only for GMs, because players can't hide tokens. */
async function hideTarget(message) {
  if (message.getFlag(MODULE_ID, STATE) !== "ready") return [];
  const token = await fromUuid(getHitTargetUuids(message)[0]);
  if (!token) return [{ key: "tokenMoves.tokenGone" }];
  const { name } = token;
  if (token.hidden) return [{ key: "foldSpace.alreadyHidden", data: { name } }];

  await token.update({
    hidden: true,
    [`flags.${MODULE_ID}.${HIDDEN_BY}`]: message.id,
  });
  await message.setFlag(MODULE_ID, STATE, "hidden");
  return [];
}

async function requestHide(message) {
  if (game.user.isGM) return hideTarget(message);
  const gm = game.users.activeGM;
  if (!gm) return [{ key: "foldSpace.gmNeeded" }];
  return gm.query(
    HIDE_QUERY,
    { messageId: message.id },
    { timeout: QUERY_TIMEOUT },
  );
}

/**
 * Shows a hidden target again. If its space was taken since, its player is asked to
 * move it. Only for GMs.
 * @param {TokenDocument} token
 * @param {string} state - The new state of the attack's card.
 */
async function bringBack(token, state) {
  const messageId = token.getFlag(MODULE_ID, HIDDEN_BY);
  if (!messageId) return;
  // The GM could have shown it by hand
  const wasHidden = token.hidden;
  if (wasHidden) await token.update({ hidden: false });
  await token.unsetFlag(MODULE_ID, HIDDEN_BY);
  await game.messages.get(messageId)?.setFlag(MODULE_ID, STATE, state);
  if (!wasHidden) return;

  const others = findTokensIn(token.parent, getSpaces(token), [token]);
  if (others.length === 0) return;
  const names = others.map(({ name }) => name).join(", ");
  await postPrompt(SPACE_TAKEN, {
    token,
    texts: [{ key: "foldSpace.taken", data: { name: token.name, names } }],
    data: {},
  });
}

async function bringBackTarget(message) {
  const token = await fromUuid(getHitTargetUuids(message)[0]);
  if (!token) return [{ key: "tokenMoves.tokenGone" }];
  // It can be hidden again, because its turn hasn't started
  if (token.getFlag(MODULE_ID, HIDDEN_BY) === message.id)
    await bringBack(token, "ready");
  else await message.setFlag(MODULE_ID, STATE, "returned");
  return [];
}

/** The icon and text of the button for each state. */
const BUTTONS = {
  ready: { icon: "fa-eye-slash", label: "foldSpace.button" },
  hidden: { icon: "fa-check", label: "foldSpace.hidden" },
  returned: { icon: "fa-check", label: "foldSpace.returned" },
};

function addFoldSpaceButtons(message, html) {
  const state = message.getFlag(MODULE_ID, STATE);
  if (!BUTTONS[state] || !canUseCardButtons(message)) return;
  if (getHitTargetUuids(message).length === 0) return;

  const { icon, label } = BUTTONS[state];
  const button = createButton(
    "fold-space-btn",
    icon,
    localize(label),
    (event) => runButton(event, getTitle(), () => requestHide(message)),
  );
  button.disabled = state !== "ready";
  const section = createSection("fold-space-container");
  section.append(button);
  if (state === "hidden" && game.user.isGM)
    section.append(
      createButton(
        "bring-back-btn",
        "fa-eye",
        localize("foldSpace.bringBack"),
        (event) => runButton(event, getTitle(), () => bringBackTarget(message)),
      ),
    );
  html.querySelector(".message-content")?.append(section);
}

export function initFoldSpaceHooks() {
  // This only names a message, whose flags say who to hide
  CONFIG.queries[HIDE_QUERY] = async ({ messageId }) => {
    const message = game.messages.get(messageId);
    return message
      ? hideTarget(message)
      : [{ key: "notifications.messageGone" }];
  };
  // This only tells the player what to do, so there is nothing to answer
  registerPrompt(SPACE_TAKEN, {
    canAnswer: () => false,
    getTitle,
    getAnswers: () => [],
  });

  Hooks.on("renderChatMessageHTML", addFoldSpaceButtons);
  // This doesn't depend on the setting, because nobody would stay hidden for good
  onTurnStart(({ token }) => token && bringBack(token, "returned"));
  Hooks.on(SCENE_END, async () => {
    for (const { tokens } of game.scenes)
      for (const token of tokens.filter((t) => t.getFlag(MODULE_ID, HIDDEN_BY)))
        await bringBack(token, "returned");
  });
}
