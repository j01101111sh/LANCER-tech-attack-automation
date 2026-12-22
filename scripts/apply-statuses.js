import {
  addCardFlags,
  canUseCardButtons,
  getHitTargetUuids,
  runButton,
} from "./chat-cards.js";
import { localize, localizeNotification } from "./i18n.js";
import {
  chooseMarkData,
  createMark,
  findReplacedActors,
  getMarkLabel,
  getMarkTitle,
  isLasting,
  isMark,
  needsChoice,
} from "./marks.js";
import { allowsSave, getFailedSavers, hasSaves } from "./saves.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";
import { extendExpiry, startExpiry } from "./status-expiry.js";
import { STATUS_LIDS, getStatusId, hasStatus } from "./statuses.js";

const APPLY_QUERY = `${MODULE_ID}.applyStatuses`;
const QUERY_TIMEOUT = 10_000;

/** Statuses that don't end by themselves. Targets have to stand up from Prone. */
const LASTING_STATUSES = [STATUS_LIDS.prone];

/**
 * The invades that have an Apply button, by their key in `INVADES`. `label` is the
 * key of the button's text. If characters
 * can save against one, the button is only for those that failed. `getStatuses`
 * returns the statuses that a target gets, which can depend on the ones it already
 * has. They last until the end of its next turn, or with `untilAlone`, until it
 * ends a turn that it isn't adjacent to any character.
 */
const EFFECTS = {
  balanceControlLockout: {
    label: "applyStatuses.proneOrImmobilized",
    getStatuses: (actor) =>
      hasStatus(actor, STATUS_LIDS.prone)
        ? [STATUS_LIDS.immobilized]
        : [STATUS_LIDS.prone],
  },
  ejectPowerCores: {
    label: "applyStatuses.jammed",
    getStatuses: () => [STATUS_LIDS.jammed],
  },
  fragmentSignal: {
    label: "applyStatuses.impairedAndSlowed",
    getStatuses: () => [STATUS_LIDS.impaired, STATUS_LIDS.slowed],
  },
  logicBomb: {
    label: "applyStatuses.slowed",
    getStatuses: () => [STATUS_LIDS.slowed],
    untilAlone: true,
  },
  smite: {
    label: "applyStatuses.stunned",
    getStatuses: () => [STATUS_LIDS.stunned],
  },
  terrify: {
    label: "applyStatuses.impaired",
    getStatuses: () => [STATUS_LIDS.impaired],
  },
};

/**
 * Finds what the Apply button does for an invade. Invades with a mark aren't in
 * `EFFECTS`, because they all work the same way.
 */
function getEffect(key) {
  return EFFECTS[key] ?? (isMark(key) ? { isMark: true } : undefined);
}

/** IDs of the messages whose statuses this client is changing right now. */
const inProgress = new Set();

/**
 * Adds the Apply button to the card that is about to be printed, if the invade
 * has one. Marks don't depend on the button's setting, because they are applied
 * without a click and can't be dragged.
 * @param {object} state - The state of the tech attack.
 * @param {string} effect - The invade's key.
 */
export function offerStatuses({ actor }, effect) {
  if (!getEffect(effect)) return;
  if (!isMark(effect) && !isAutomationEnabled("applyStatuses")) return;
  // Without the saves, there is no telling who gets the status
  if (allowsSave(effect) && !isAutomationEnabled("rollSaves")) return;
  addCardFlags(actor, { statusEffect: effect });
}

/**
 * What the Apply button did: the UUID of each token that it was used on, with the
 * IDs of the active effects that were added to it. Statuses that a target
 * already had aren't included, so that undoing leaves them alone.
 * @returns {{uuid: string, effectIds: string[]}[]|undefined} Undefined if the
 * statuses haven't been applied, or if that was undone.
 */
function getAppliedEffects(message) {
  return message.getFlag(MODULE_ID, "appliedEffects");
}

/**
 * Finds the tokens that the Apply button is for. It can be used once, or if
 * characters can save, again when more of them have failed.
 */
function getPendingUuids(message) {
  const applied = getAppliedEffects(message);
  if (!hasSaves(message)) return applied ? [] : getHitTargetUuids(message);
  return getFailedSavers(message)
    .map(({ uuid }) => uuid)
    .filter((uuid) => !applied?.some((entry) => entry.uuid === uuid));
}

async function getPendingTokens(message) {
  const tokens = await Promise.all(
    getPendingUuids(message).map((uuid) => fromUuid(uuid)),
  );
  return tokens.filter((token) => token?.actor);
}

/** Puts an invade's own effect on a target. Most end with its next turn. */
async function applyMark(actor, key, message) {
  const mark = await createMark(actor, key, message);
  if (!isLasting(key)) await startExpiry(actor, mark);
  return mark.id;
}

/**
 * Applies an attack's statuses to the targets that get them. The current user must own
 * those targets.
 * @returns {Promise<Text[]>} Warnings for the user who clicked the button.
 */
async function applyStatuses(message) {
  const key = message.getFlag(MODULE_ID, "statusEffect");
  const effect = getEffect(key);
  if (!effect || inProgress.has(message.id)) return [];
  if (getPendingUuids(message).length === 0) return [];

  inProgress.add(message.id);
  try {
    const tokens = await getPendingTokens(message);
    if (tokens.length === 0) return [{ key: "applyStatuses.targetsGone" }];

    const warnings = [];
    const appliedEffects = [...(getAppliedEffects(message) ?? [])];
    for (const token of tokens) {
      const effectIds = [];
      let failed = false;
      try {
        if (effect.isMark)
          effectIds.push(await applyMark(token.actor, key, message));
        const statuses = effect.getStatuses?.(token.actor) ?? [];
        for (const lids of statuses) {
          const statusId = getStatusId(lids);
          // This only returns an active effect if it added one
          const added = await token.actor.toggleStatusEffect(statusId, {
            active: true,
          });
          if (added?.id) effectIds.push(added.id);

          if (LASTING_STATUSES.includes(lids)) continue;
          if (added?.id)
            await startExpiry(token.actor, added, effect.untilAlone);
          else await extendExpiry(token.actor, statusId, effect.untilAlone);
        }
      } catch (error) {
        // One failed target shouldn't stop the remaining ones
        console.error(
          "Lancer Tech Attack Automation | Applying statuses failed:",
          error,
        );
        failed = true;
        warnings.push({
          key: "applyStatuses.applyFailed",
          data: { name: token.name },
        });
      }
      if (!failed || effectIds.length > 0)
        appliedEffects.push({ uuid: token.uuid, effectIds });
    }

    // Saving the flag re-renders the message with the button disabled. Leave
    // the button usable if nothing could be applied.
    if (appliedEffects.length > 0)
      await message.setFlag(MODULE_ID, "appliedEffects", appliedEffects);
    return warnings;
  } finally {
    inProgress.delete(message.id);
  }
}

/**
 * Removes the statuses that the Apply button added, and makes it usable again.
 * Only for GMs, who can edit every target.
 * @returns {Promise<Text[]>} Warnings for the user who clicked the button.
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
        warnings.push({
          key: "applyStatuses.undoFailed",
          data: { name: token.name },
        });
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
 * Applies the statuses on this client if the user owns every target that gets or
 * loses them. Otherwise, asks the GM's client to do it.
 */
async function requestStatuses(message) {
  const actors = (await getPendingTokens(message)).map((token) => token.actor);
  const key = message.getFlag(MODULE_ID, "statusEffect");
  const replaced = findReplacedActors(key, message);
  if ([...actors, ...replaced].every((actor) => actor.isOwner))
    return applyStatuses(message);

  const gm = game.users.activeGM;
  if (!gm) return [{ key: "applyStatuses.gmNeeded" }];
  return gm.query(
    APPLY_QUERY,
    { messageId: message.id },
    { timeout: QUERY_TIMEOUT },
  );
}

/** Applies an attack's statuses after a click, once the attacker made its choice. */
async function chooseAndRequest(message) {
  const key = message.getFlag(MODULE_ID, "statusEffect");
  const warnings =
    isMark(key) &&
    needsChoice(key, message) &&
    (await chooseMarkData(key, message));
  return warnings || requestStatuses(message);
}

/**
 * Applies the mark of an invade as soon as its card shows that it hit. If the
 * attacker has to choose something, it waits for a click on the card's button.
 */
async function applyMarkOnHit(message) {
  const key = message.getFlag(MODULE_ID, "statusEffect");
  if (!isMark(key) || needsChoice(key, message)) return;
  if (getPendingUuids(message).length === 0) return;

  // If this fails, the button on the card can still be used
  const title = getMarkTitle(key);
  try {
    for (const warning of await requestStatuses(message))
      ui.notifications.warn(localizeNotification(title, warning));
  } catch (error) {
    console.error("Lancer Tech Attack Automation | Marking failed:", error);
    ui.notifications.error(
      localizeNotification(title, { key: "notifications.error" }),
    );
  }
}

/** The texts of the Apply button, before and after it was used. */
function getLabels(key, message) {
  if (isMark(key))
    return {
      apply: getMarkLabel(key, message),
      applied: localize("marks.applied", { invade: getMarkTitle(key) }),
    };
  return {
    apply: localize(EFFECTS[key].label),
    applied: localize("applyStatuses.applied"),
  };
}

function addStatusButtons(message, html) {
  const key = message.getFlag(MODULE_ID, "statusEffect");
  if (!getEffect(key) || !canUseCardButtons(message)) return;
  const labels = getLabels(key, message);

  const canApply = getPendingUuids(message).length > 0;
  const canUndo = !!getAppliedEffects(message) && game.user.isGM;
  // There is nothing to show if the attack missed, or if nobody failed a save
  if (!canApply && !getAppliedEffects(message)) return;
  html.querySelector(".message-content")?.insertAdjacentHTML(
    "beforeend",
    `<div class="lancer apply-statuses-container" style="margin-top: 5px; border-top: 1px solid var(--color-border-dark); padding-top: 5px;">
        <button class="apply-statuses-btn flow-button lancer-button" ${canApply ? "" : "disabled"}>
            ${
              canApply
                ? `<i class="fas fa-bolt"></i> ${labels.apply}`
                : `<i class="fas fa-check"></i> ${labels.applied}`
            }
        </button>
        ${
          canUndo
            ? `<button class="undo-statuses-btn flow-button lancer-button">
                <i class="fas fa-undo"></i> ${localize("applyStatuses.undo")}
            </button>`
            : ""
        }
    </div>`,
  );
  html
    .querySelector(".apply-statuses-btn")
    ?.addEventListener("click", (event) =>
      runButton(event, localize("applyStatuses.title"), () =>
        chooseAndRequest(message),
      ),
    );

  const undoButton = html.querySelector(".undo-statuses-btn");
  if (!undoButton) return;
  undoButton.title = localize("applyStatuses.undoHint");
  undoButton.addEventListener("click", (event) =>
    runButton(event, localize("applyStatuses.undoTitle"), () =>
      undoStatuses(message),
    ),
  );
}

export function initApplyStatusesHooks() {
  // Players usually can't edit enemy tokens, so their clients send this query to
  // the GM's. It only names a message, whose flags say what to apply to whom.
  CONFIG.queries[APPLY_QUERY] = async ({ messageId }) => {
    const message = game.messages.get(messageId);
    return message
      ? applyStatuses(message)
      : [{ key: "notifications.messageGone" }];
  };

  Hooks.on("renderChatMessageHTML", addStatusButtons);
  Hooks.on("createChatMessage", (message, options, userId) => {
    if (userId === game.user.id) applyMarkOnHit(message);
  });
}
