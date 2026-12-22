import {
  addCardFlags,
  canUseCardButtons,
  createButton,
  createSection,
  getHitTargetUuids,
  runButton,
} from "../chat-cards.js";
import { rollDamage } from "../damage-rolls.js";
import { localize } from "../i18n.js";
import { MODULE_ID, isAutomationEnabled } from "../settings.js";
import { findNearbyTokens, isCharacter, pickTokens } from "../tokens.js";
import { getInvadeKey } from "./invades.js";

/** How far away tokens can be to be listed, in spaces. */
const LISTED_RANGE = 3;

const INVADE_HEAT = 2;
const HEAT_PER_CHARACTER = 2;
const MAX_EXTRA_HEAT = 6;

/** Whether a tech attack is Sear, and this module rolls its heat. */
export function isSear(state) {
  return isAutomationEnabled("sear") && getInvadeKey(state) === "sear";
}

/** Adds the button for the heat of Sear to the card that is about to be printed. */
export function offerSear(state) {
  if (isSear(state)) addCardFlags(state.actor, { sear: true });
}

/**
 * Lets the user pick the characters that count, and prints Lancer's damage card with
 * the heat for them and the invade's own.
 * @returns {Promise<Text[]>} Warnings for the user who clicked the button.
 */
async function rollSearHeat(message) {
  // Ranges can only be measured between tokens on the scene that is shown
  const targets = getHitTargetUuids(message)
    .map((uuid) => fromUuidSync(uuid))
    .filter((target) => target?.object);
  if (targets.length === 0) return [{ key: "notifications.targetNotOnScene" }];

  const invade = localize("settings.sear.name");
  const nearby = findNearbyTokens(targets, LISTED_RANGE).filter(
    ({ isTarget }) => !isTarget,
  );
  const tokens =
    nearby.length === 0
      ? []
      : await pickTokens(nearby, {
          title: localize("sear.windowTitle", { invade }),
          hint: localize("sear.windowHint"),
          ok: { label: localize("sear.confirm"), icon: "fas fa-dice-d20" },
          // Characters are only Engaged with others that are adjacent
          isPreselected: ({ token, range }) =>
            range <= 1 &&
            isCharacter(token.actor) &&
            token.actor.system.size >= 1,
        });
  if (!tokens) return [];

  const extra = Math.min(tokens.length * HEAT_PER_CHARACTER, MAX_EXTRA_HEAT);
  await rollDamage(game.actors.get(message.speaker.actor), {
    title: localize("damage.title", { name: invade }),
    invade: true,
    hit_results: targets.map(({ object }) => ({
      target: object,
      total: "10",
      hit: true,
    })),
    damage: [{ type: "Heat", val: `${INVADE_HEAT + extra}` }],
  });
  // This renders the message again with the button disabled
  await message.setFlag(MODULE_ID, "searRolled", true);
  return [];
}

export function initSearHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    if (!message.getFlag(MODULE_ID, "sear") || !canUseCardButtons(message))
      return;
    if (getHitTargetUuids(message).length === 0) return;

    const isRolled = !!message.getFlag(MODULE_ID, "searRolled");
    const button = createButton(
      "sear-btn",
      isRolled ? "fa-check" : "fa-fire",
      localize(isRolled ? "sear.rolled" : "sear.button"),
      (event) =>
        runButton(event, localize("settings.sear.name"), () =>
          rollSearHeat(message),
        ),
    );
    button.disabled = isRolled;
    const section = createSection("sear-container");
    section.append(button);
    html.querySelector(".message-content")?.append(section);
  });
}
