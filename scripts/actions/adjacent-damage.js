import {
  addCardFlags,
  canUseCardButtons,
  getHitTargetUuids,
  runButton,
} from "../chat-cards.js";
import { rollDamage } from "../damage-rolls.js";
import { MODULE_ID } from "../settings.js";
import { getInvadeKey } from "./invades.js";

const TITLE = "Eject Power Cores";

/** How far away tokens can be to be listed, in spaces. Only adjacent ones are preselected. */
const LISTED_RANGE = 3;

/** Adds the button for adjacent characters to the card of Eject Power Cores. */
export function offerAdjacentDamage(state) {
  if (getInvadeKey(state) === "ejectPowerCores")
    addCardFlags(state.actor, { adjacentDamage: true });
}

/** Whether an actor is a character. Of all deployables, only drones are. */
function isCharacter(actor) {
  return actor.type !== "deployable" || actor.system.type === "Drone";
}

/**
 * Finds the tokens near the targets that were hit, closest first. The targets
 * themselves aren't included, and neither are tokens that the user can't see.
 * @returns {{token: Token, range: number}[]}
 */
function findNearbyTokens(targets) {
  return canvas.tokens.placeables
    .filter(
      (token) =>
        token.actor && token.visible && !targets.includes(token.document),
    )
    .map((token) => ({
      token,
      // Lancer measures this between the closest spaces that the tokens occupy
      range: Math.min(...targets.map((t) => t.computeRange(token.document))),
    }))
    .filter(({ range }) => range <= LISTED_RANGE)
    .sort((a, b) => a.range - b.range);
}

/**
 * Asks which tokens take the damage. Adjacent characters are preselected.
 * @returns {Promise<Token[]|null>} Null if the user closes the window.
 */
async function pickTokens(nearby) {
  const content = document.createElement("div");
  content.innerHTML =
    "<p>Choose who takes 2 energy damage. Elevation isn't checked.</p>";
  for (const { token, range } of nearby) {
    const label = document.createElement("label");
    label.className = "checkbox";
    label.style.display = "block";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = token.id;
    // This is the attribute because Foundry may copy the HTML of the list
    input.toggleAttribute("checked", range <= 1 && isCharacter(token.actor));
    const distance =
      range <= 1 ? "adjacent" : `${Math.ceil(range)} spaces away`;
    label.append(input, ` ${token.name} (${distance})`);
    content.append(label);
  }

  const picked = await foundry.applications.api.DialogV2.input({
    window: { title: `${TITLE}: Adjacent Characters` },
    content,
    ok: { label: "Roll Damage", icon: "fas fa-dice-d20" },
    rejectClose: false,
  });
  if (!picked) return null;
  return nearby.map(({ token }) => token).filter((token) => picked[token.id]);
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
  if (targets.length === 0) return ["The target isn't on the current scene."];

  const nearby = findNearbyTokens(targets);
  if (nearby.length === 0) return ["There is nobody near the target."];

  const tokens = await pickTokens(nearby);
  if (!tokens?.length) return [];

  await rollDamage(game.actors.get(message.speaker.actor), {
    title: `${TITLE} DAMAGE`,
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
            <i class="fas fa-burst"></i> Damage Adjacent Characters
        </button>
    </div>`,
    );
    html
      .querySelector(".adjacent-damage-btn")
      ?.addEventListener("click", (event) =>
        runButton(event, TITLE, () => rollAdjacentDamage(message)),
      );
  });
}
