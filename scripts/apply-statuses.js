import { canUseCardButtons } from "./chat-cards.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";
import { extendExpiry, startExpiry } from "./status-expiry.js";
import { STATUS_LIDS, getStatusId, hasStatus } from "./statuses.js";

const APPLY_QUERY = `${MODULE_ID}.applyStatuses`;
const QUERY_TIMEOUT = 10_000;

/** Statuses that don't end by themselves. Targets have to stand up from Prone. */
const LASTING_STATUSES = [STATUS_LIDS.prone];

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

/** IDs of the messages whose statuses this client is changing right now. */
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
 * What the Apply button did: the UUID of each token that got statuses, with the
 * IDs of the active effects that were added to it. Statuses that a target
 * already had aren't included, so that undoing leaves them alone.
 * @returns {{uuid: string, effectIds: string[]}[]|undefined} Undefined if the
 * statuses haven't been applied, or if that was undone.
 */
function getAppliedEffects(message) {
  return message.getFlag(MODULE_ID, "appliedEffects");
}

/**
 * Applies an attack's statuses to the targets it hit. The current user must own
 * those targets.
 * @returns {Promise<string[]>} Warnings for the user who clicked the button.
 */
async function applyStatuses(message) {
  const effect = EFFECTS[message.getFlag(MODULE_ID, "statusEffect")];
  if (!effect || getAppliedEffects(message) || inProgress.has(message.id))
    return [];

  inProgress.add(message.id);
  try {
    const tokens = await getHitTokens(message);
    if (tokens.length === 0) return ["The targets no longer exist."];

    const warnings = [];
    const appliedEffects = [];
    for (const token of tokens) {
      const effectIds = [];
      try {
        for (const lids of effect.getStatuses(token.actor)) {
          const statusId = getStatusId(lids);
          // This only returns an active effect if it added one
          const added = await token.actor.toggleStatusEffect(statusId, {
            active: true,
          });
          if (added?.id) effectIds.push(added.id);

          if (LASTING_STATUSES.includes(lids)) continue;
          if (added?.id) await startExpiry(token.actor, added);
          else await extendExpiry(token.actor, statusId);
        }
      } catch (error) {
        // One failed target shouldn't stop the remaining ones
        console.error(
          "Lancer Tech Attack Automation | Applying statuses failed:",
          error,
        );
        warnings.push(`Couldn't apply every status to ${token.name}.`);
      }
      if (effectIds.length > 0)
        appliedEffects.push({ uuid: token.uuid, effectIds });
    }

    // Saving the flag re-renders the message with the button disabled. Leave
    // the button usable if nothing could be applied.
    if (warnings.length < tokens.length || appliedEffects.length > 0)
      await message.setFlag(MODULE_ID, "appliedEffects", appliedEffects);
    return warnings;
  } finally {
    inProgress.delete(message.id);
  }
}

/**
 * Removes the statuses that the Apply button added, and makes it usable again.
 * Only for GMs, who can edit every target.
 * @returns {Promise<string[]>} Warnings for the user who clicked the button.
 */
async function undoStatuses(message) {
  const appliedEffects = getAppliedEffects(message);
  if (!appliedEffects || inProgress.has(message.id)) return [];

  inProgress.add(message.id);
  try {
    const warnings = [];
    const remaining = [];
    for (const { uuid, effectIds } of appliedEffects) {
      const token = await fromUuid(uuid);
      try {
        // The token or the status may have been removed by hand since
        for (const id of effectIds)
          await token?.actor?.effects.get(id)?.delete();
      } catch (error) {
        console.error(
          "Lancer Tech Attack Automation | Removing statuses failed:",
          error,
        );
        warnings.push(`Couldn't remove every status from ${token.name}.`);
        remaining.push({ uuid, effectIds });
      }
    }

    // Changing the flag re-renders the message with the right buttons. Keep what
    // couldn't be removed, so the GM can try again.
    if (remaining.length > 0)
      await message.setFlag(MODULE_ID, "appliedEffects", remaining);
    else await message.unsetFlag(MODULE_ID, "appliedEffects");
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

/**
 * Runs a button's action once at a time, and shows its warnings.
 * @param {string} title - The start of each notification.
 * @param {Function} action - Returns a promise of the warnings to show.
 */
async function runButton(event, title, action) {
  event.preventDefault();
  const button = event.currentTarget;
  if (button.disabled) return;
  button.disabled = true;

  try {
    for (const warning of await action())
      ui.notifications.warn(`${title}: ${warning}`);
  } catch (error) {
    console.error(`Lancer Tech Attack Automation | ${title} failed:`, error);
    ui.notifications.error(
      `${title}: Something went wrong. See the console for details.`,
    );
  } finally {
    // If it worked, the message has been rendered again with new buttons. This
    // is for when it didn't.
    button.disabled = false;
  }
}

function addStatusButtons(message, html) {
  const effect = EFFECTS[message.getFlag(MODULE_ID, "statusEffect")];
  if (!effect || getHitTargetUuids(message).length === 0) return;
  if (!canUseCardButtons(message)) return;

  const applied = !!getAppliedEffects(message);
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
        ${
          applied && game.user.isGM
            ? `<button class="undo-statuses-btn flow-button lancer-button" title="Remove the statuses that this card applied">
                <i class="fas fa-undo"></i> Undo
            </button>`
            : ""
        }
    </div>`,
  );
  html
    .querySelector(".apply-statuses-btn")
    ?.addEventListener("click", (event) =>
      runButton(event, "Apply statuses", () => requestStatuses(message)),
    );
  html
    .querySelector(".undo-statuses-btn")
    ?.addEventListener("click", (event) =>
      runButton(event, "Undo statuses", () => undoStatuses(message)),
    );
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

  Hooks.on("renderChatMessageHTML", addStatusButtons);
}
