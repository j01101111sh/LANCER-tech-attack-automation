import { getInvadeKey } from "./actions/invades.js";
import { addCardFlags } from "./chat-cards.js";
import { getFailedSavers, hasSaves } from "./saves.js";
import { MODULE_ID } from "./settings.js";
import { STATUS_LIDS, hasStatus } from "./statuses.js";

/**
 * The world setting that counts the scenes in the story. Attack cards save the
 * number of the scene they were made in, so changing it clears every record.
 */
const SCENE_NUMBER = "sceneNumber";

/**
 * The invades that can only be used once per scene on each character, by their key
 * in `INVADES`. `counts` says if a hit on an actor uses up its limit, and is
 * always true if left out. `warning` follows the names of the targets that were
 * already affected.
 */
const LIMITS = {
  balanceControlLockout: {
    // Only Immobilizing is limited, which needs a target that is already Prone
    counts: (actor) => hasStatus(actor, STATUS_LIDS.prone),
    warning:
      "already Immobilized by Balance Control Lockout this scene. It can only Immobilize each character 1/scene.",
  },
  ejectPowerCores: {
    warning:
      "already hit by Eject Power Cores this scene. It can only be used 1/scene on each character.",
  },
  systemCrusher: {
    warning:
      "already hit by System Crusher this scene. It can only be used 1/scene on each character.",
  },
  smite: {
    // This is about hits because the save isn't known if the saves setting is off
    warning:
      "already hit by Smite this scene. It can only Stun each character 1/scene.",
  },
};

const getSceneNumber = () => game.settings.get(MODULE_ID, SCENE_NUMBER);

/**
 * Whether an earlier attack in this scene used up a limit on an actor. The
 * attacks' own cards are the records, so nobody has to edit the target, and
 * deleting a card also takes back its use. If a card has saves, it only counts for
 * the actors that failed.
 */
function isUsedUp(key, actor) {
  const sceneNumber = getSceneNumber();
  return [...game.messages.values()].some((message) => {
    const use = message.getFlag(MODULE_ID, "sceneLimit");
    return (
      use?.key === key &&
      use.sceneNumber === sceneNumber &&
      use.actorUuids.includes(actor.uuid) &&
      (!hasSaves(message) ||
        getFailedSavers(message).some((s) => s.actorUuid === actor.uuid))
    );
  });
}

/** Finds the tokens that an attack would use its limit on, and has already. */
function findUses(key, limit, tokens) {
  const counted = tokens.filter(
    ({ actor }) => actor && (limit.counts?.(actor) ?? true),
  );
  const repeated = counted.filter(({ actor }) => isUsedUp(key, actor));
  return { counted, repeated };
}

function getWarning(limit, tokens) {
  const names = tokens.map((token) => token.name).join(", ");
  return `${names}: ${limit.warning}`;
}

/** Warns the attacker before the roll, while the attack can still be canceled. */
export function warnAboutSceneLimit(state) {
  const key = getInvadeKey(state);
  const limit = LIMITS[key];
  if (!limit) return;

  const { repeated } = findUses(key, limit, [...game.user.targets]);
  if (repeated.length > 0) ui.notifications.warn(getWarning(limit, repeated));
}

/**
 * Records the targets that were hit on the card that is about to be printed, and
 * adds a warning to it if the limit was already used up on any of them.
 */
export function recordSceneLimit(state) {
  const key = getInvadeKey(state);
  const limit = LIMITS[key];
  if (!limit) return;

  const { actor, data } = state;
  const hits = data.hit_results.filter((h) => h.hit).map((h) => h.target);
  const { counted, repeated } = findUses(key, limit, hits);
  if (counted.length === 0) return;

  addCardFlags(actor, {
    sceneLimit: {
      key,
      sceneNumber: getSceneNumber(),
      actorUuids: counted.map((token) => token.actor.uuid),
    },
  });
  if (repeated.length > 0) {
    const note = document.createElement("p");
    note.className = "scene-limit-warning";
    note.innerHTML = '<i class="fas fa-triangle-exclamation"></i> ';
    note.append(getWarning(limit, repeated));
    data.effect = `${data.effect ?? ""}${note.outerHTML}`;
  }
}

/** Starts a new scene, so every limit can be used again. Only for GMs. */
async function resetSceneLimits() {
  await game.settings.set(MODULE_ID, SCENE_NUMBER, getSceneNumber() + 1);
}

export function registerSceneLimitSettings() {
  game.settings.register(MODULE_ID, SCENE_NUMBER, {
    scope: "world",
    config: false,
    type: Number,
    default: 1,
  });

  // Foundry's settings can only have buttons that open a window, so this one
  // opens a confirmation instead of a window of its own
  class ResetSceneLimits extends foundry.applications.api.ApplicationV2 {
    async render() {
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Reset 1/scene Limits" },
        content:
          "<p>Start a new scene? Invades that are limited to 1/scene can then be used on every character again.</p>",
        rejectClose: false,
      });
      if (confirmed) {
        await resetSceneLimits();
        ui.notifications.info("The 1/scene limits were reset.");
      }
      return this;
    }
  }
  game.settings.registerMenu(MODULE_ID, "resetSceneLimits", {
    name: "1/scene limits",
    label: "Reset Limits",
    hint: "Clear the recorded uses of 1/scene invades. This also happens when a combat ends.",
    icon: "fas fa-undo",
    type: ResetSceneLimits,
    restricted: true,
  });
}

export function initSceneLimitHooks() {
  Hooks.on("deleteCombat", async (combat) => {
    // Only one client should do this, and only GMs can change world settings
    if (combat.started && game.users.activeGM?.isSelf) await resetSceneLimits();
  });
}
