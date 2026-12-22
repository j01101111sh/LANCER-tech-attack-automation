import { canUseCardButtons } from "./chat-cards.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";
import { STATUS_LIDS, getStatusId, hasStatus } from "./statuses.js";

const APPLY_QUERY = `${MODULE_ID}.applyStatuses`;
const QUERY_TIMEOUT = 10_000;

/**
 * The invades that have an Apply button. `getStatuses` returns the statuses that
 * a target gets, which can depend on the ones it already has.
 */
const EFFECTS = {
  balanceControlLockout: {
    label: "Apply Prone or Immobilized",
    getStatuses: (actor) =>
      hasStatus(actor, STATUS_LIDS.prone)
        ? [STATUS_LIDS.immobilized]
        : [STATUS_LIDS.prone],
  },
  ejectPowerCores: {
    label: "Apply Jammed",
    getStatuses: () => [STATUS_LIDS.jammed],
  },
  fragmentSignal: {
    label: "Apply Impaired and Slowed",
    getStatuses: () => [STATUS_LIDS.impaired, STATUS_LIDS.slowed],
  },
};

/**
 * The tech attack whose chat card is being printed, if its statuses can be
 * applied: the attacker's UUID and a key of `EFFECTS`.
 */
let currentAttack = null;

/** IDs of the messages whose statuses this client is applying right now. */
const inProgress = new Set();

/** Adds the Apply button to the card that is about to be printed. */
export function offerStatuses({ actor }, effect) {
  if (!isAutomationEnabled("applyStatuses")) return;
  currentAttack = { attackerUuid: actor.uuid, effect };
}

/** Runs before and after a tech attack's chat card is printed. */
export function clearOfferedStatuses() {
  currentAttack = null;
}

/** Finds the tokens that an attack hit. Lancer saves the results on its card. */
function getHitTargetUuids(message) {
  const targets = message.getFlag("lancer", "attackData.targets") ?? [];
  return targets.filter((t) => t.hit).map((t) => t.uuid);
}

async function getHitTokens(message) {
  const tokens = await Promise.all(
    getHitTargetUuids(message).map((uuid) => fromUuid(uuid)),
  );
  return tokens.filter((token) => token?.actor);
}

/**
 * Applies an attack's statuses to the targets it hit. The current user must own
 * those targets.
 * @returns {Promise<string[]>} Warnings for the user who clicked the button.
 */
async function applyStatuses(message) {
  const effect = EFFECTS[message.getFlag(MODULE_ID, "statusEffect")];
  if (
    !effect ||
    message.getFlag(MODULE_ID, "statusesApplied") ||
    inProgress.has(message.id)
  )
    return [];

  inProgress.add(message.id);
  try {
    const tokens = await getHitTokens(message);
    if (tokens.length === 0) return ["The targets no longer exist."];

    const warnings = [];
    for (const token of tokens) {
      try {
        for (const lids of effect.getStatuses(token.actor))
          await token.actor.toggleStatusEffect(getStatusId(lids), {
            active: true,
          });
      } catch (error) {
        // One failed target shouldn't stop the remaining ones
        console.error(
          "Lancer Tech Attack Automation | Applying statuses failed:",
          error,
        );
        warnings.push(`Couldn't apply every status to ${token.name}.`);
      }
    }

    // Saving the flag re-renders the message with the button disabled. Leave
    // the button usable if no target got its statuses.
    if (warnings.length < tokens.length)
      await message.setFlag(MODULE_ID, "statusesApplied", true);
    return warnings;
  } finally {
    inProgress.delete(message.id);
  }
}

/**
 * Applies the statuses on this client if the user owns every target that was
 * hit. Otherwise, asks the GM's client to do it.
 */
async function requestStatuses(message) {
  const tokens = await getHitTokens(message);
  if (tokens.every((token) => token.actor.isOwner))
    return applyStatuses(message);

  const gm = game.users.activeGM;
  if (!gm) return ["A GM must be online to apply statuses to these targets."];
  return gm.query(
    APPLY_QUERY,
    { messageId: message.id },
    { timeout: QUERY_TIMEOUT },
  );
}

async function onClickApply(event, message) {
  event.preventDefault();
  const button = event.currentTarget;
  if (button.disabled) return;
  button.disabled = true;

  try {
    for (const warning of await requestStatuses(message))
      ui.notifications.warn(`Apply statuses: ${warning}`);
  } catch (error) {
    console.error(
      "Lancer Tech Attack Automation | Applying statuses failed:",
      error,
    );
    ui.notifications.error(
      "Apply statuses: The statuses couldn't be applied. See the console for details.",
    );
  } finally {
    button.disabled = !!message.getFlag(MODULE_ID, "statusesApplied");
  }
}

function addApplyButton(message, html) {
  const effect = EFFECTS[message.getFlag(MODULE_ID, "statusEffect")];
  if (!effect || getHitTargetUuids(message).length === 0) return;
  if (!canUseCardButtons(message)) return;

  const applied = message.getFlag(MODULE_ID, "statusesApplied");
  html.querySelector(".message-content")?.insertAdjacentHTML(
    "beforeend",
    `<div class="lancer apply-statuses-container" style="margin-top: 5px; border-top: 1px solid var(--color-border-dark); padding-top: 5px;">
        <button class="apply-statuses-btn flow-button lancer-button" ${applied ? "disabled" : ""}>
            ${
              applied
                ? '<i class="fas fa-check"></i> Statuses Applied'
                : `<i class="fas fa-bolt"></i> ${effect.label}`
            }
        </button>
    </div>`,
  );
  html
    .querySelector(".apply-statuses-btn")
    ?.addEventListener("click", (event) => onClickApply(event, message));
}

export function initApplyStatusesHooks() {
  // Players usually can't edit enemy tokens, so their clients send this query to
  // the GM's. It only names a message, whose flags say what to apply to whom.
  CONFIG.queries[APPLY_QUERY] = async ({ messageId }) => {
    const message = game.messages.get(messageId);
    return message ? applyStatuses(message) : ["The message no longer exists."];
  };

  Hooks.on("preCreateChatMessage", (message, data, options, userId) => {
    if (!currentAttack || userId !== game.user.id) return;

    // Another message could be created while the card is being printed
    const attackerUuid = message.getFlag("lancer", "attackData.attackerUuid");
    if (attackerUuid !== currentAttack.attackerUuid) return;

    message.updateSource({
      flags: { [MODULE_ID]: { statusEffect: currentAttack.effect } },
    });
  });

  Hooks.on("renderChatMessageHTML", addApplyButton);
}
