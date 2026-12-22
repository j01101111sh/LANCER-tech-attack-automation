import {
  addCardFlags,
  canUseCardButtons,
  getHitTargetUuids,
  runButton,
} from "../chat-cards.js";
import { rollDamage } from "../damage-rolls.js";
import { localize } from "../i18n.js";
import { MODULE_ID } from "../settings.js";
import { findNearbyTokens, isCharacter, pickTokens } from "../tokens.js";
import { getInvadeKey } from "./invades.js";

/** How far away tokens can be to be listed, in spaces. Only adjacent ones are preselected. */
const LISTED_RANGE = 3;

/** Adds the button for adjacent characters to the card of Eject Power Cores. */
export function offerAdjacentDamage(state) {
  if (getInvadeKey(state) === "ejectPowerCores")
    addCardFlags(state.actor, { adjacentDamage: true });
}

/**
 * Lets the user pick the characters, and prints Lancer's damage card for them.
 * @returns {Promise<string[]>} Warnings for the user who clicked the button.
 */
async function rollAdjacentDamage(message) {
  // Ranges can only be measured between tokens on the scene that is shown
  const targets = getHitTargetUuids(message)
    .map((uuid) => fromUuidSync(uuid))
    .filter((target) => target?.object);
  if (targets.length === 0) return [{ key: "notifications.targetNotOnScene" }];

  const invade = localize("settings.ejectPowerCores.name");
  const nearby = findNearbyTokens(targets, LISTED_RANGE).filter(
    ({ isTarget }) => !isTarget,
  );
  if (nearby.length === 0) return [{ key: "adjacentDamage.nobodyNear" }];

  const tokens = await pickTokens(nearby, {
    title: localize("adjacentDamage.windowTitle", { invade }),
    hint: localize("adjacentDamage.windowHint"),
    ok: { label: localize("adjacentDamage.confirm"), icon: "fas fa-dice-d20" },
    isPreselected: ({ token, range }) => range <= 1 && isCharacter(token.actor),
  });
  if (!tokens?.length) return [];

  await rollDamage(game.actors.get(message.speaker.actor), {
    title: localize("damage.title", { name: invade }),
    hit_results: tokens.map((target) => ({ target, total: "10", hit: true })),
    damage: [{ type: "Energy", val: "2" }],
  });
  return [];
}

export function initAdjacentDamageHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    if (!message.getFlag(MODULE_ID, "adjacentDamage")) return;
    if (getHitTargetUuids(message).length === 0) return;
    if (!canUseCardButtons(message)) return;

    html.querySelector(".message-content")?.insertAdjacentHTML(
      "beforeend",
      `<div class="lancer adjacent-damage-container" style="margin-top: 5px; border-top: 1px solid var(--color-border-dark); padding-top: 5px;">
        <button class="adjacent-damage-btn flow-button lancer-button">
            <i class="fas fa-burst"></i> ${localize("adjacentDamage.button")}
        </button>
    </div>`,
    );
    html
      .querySelector(".adjacent-damage-btn")
      ?.addEventListener("click", (event) =>
        runButton(event, localize("settings.ejectPowerCores.name"), () =>
          rollAdjacentDamage(message),
        ),
      );
  });
}
