import { addCardFlags } from "../chat-cards.js";
import { rollDamage } from "../damage-rolls.js";
import { localize, localizeNotification } from "../i18n.js";
import { MODULE_ID } from "../settings.js";
import { getInvadeKey } from "./invades.js";

const SET_HEAT = `${MODULE_ID}.setSystemCrusherHeat`;

export const SYSTEM_CRUSHER_HEAT = [{ type: "Heat", val: "4" }];

/** Marks the attack and heat cards of System Crusher. */
export const SYSTEM_CRUSHER_FLAGS = { systemCrusher: true };

/**
 * The UUID of the attacker whose "Roll Damage" button was just clicked on a
 * System Crusher card. Lancer starts the damage roll without saying which card
 * it is for.
 */
let clickedAttackerUuid = null;

/** Whether a tech attack is System Crusher (Chomolungma). */
export function isSystemCrusher(state) {
  return getInvadeKey(state) === "systemCrusher";
}

/** Marks the card of System Crusher, so its Roll Damage button deals 4 heat. */
export function applySystemCrusher(state) {
  if (isSystemCrusher(state)) addCardFlags(state.actor, SYSTEM_CRUSHER_FLAGS);
}

/** Lets the "Roll Damage" button on a System Crusher card start with 4 heat. */
export function registerSystemCrusherSteps(flowSteps, flows) {
  flowSteps.set(SET_HEAT, async ({ actor, data }) => {
    if (data.invade && actor.uuid === clickedAttackerUuid) {
      data.damage = SYSTEM_CRUSHER_HEAT;
      data.cardFlags = SYSTEM_CRUSHER_FLAGS;
    }
    clickedAttackerUuid = null;
    return true;
  });
  flows.get("DamageRollFlow").insertStepBefore("showDamageHUD", SET_HEAT);
}

/**
 * Waits for Lancer to apply the heat of a System Crusher card to a target, and
 * then offers the burn if that heat took the target over its Heat Cap. Checking
 * it then accounts for resistance and for the multiplier picked on the card.
 */
function watchHeat(token, attacker) {
  const { actor } = token;
  actor.damageCalc = async function (...args) {
    // Removing the override uncovers the class's own method
    delete actor.damageCalc;
    const before = this.system.heat.value;
    const result = await this.damageCalc(...args);
    const { value, max } = this.system.heat;
    if (max > 0 && before <= max && value > max)
      await offerBurn(token, attacker);
    return result;
  };
}

/** Prints Lancer's damage card with the burn, to apply with a click. */
async function offerBurn(token, attacker) {
  try {
    await rollDamage(attacker, {
      title: localize("systemCrusher.burnTitle"),
      hit_results: [{ target: token.object, total: "10", hit: true }],
      damage: [{ type: "Burn", val: "4" }],
    });
  } catch (error) {
    console.error("Lancer Tech Attack Automation | Burn roll failed:", error);
    ui.notifications.warn(
      localizeNotification(localize("settings.systemCrusher.name"), {
        key: "systemCrusher.burnFailed",
        data: { name: token.name },
      }),
    );
  }
}

export function initSystemCrusherHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const isCrusher = !!message.getFlag(MODULE_ID, "systemCrusher");

    // These run while the click is still on its way to the button, so they are
    // always done before Lancer's own handler starts
    const attackerUuid = message.getFlag("lancer", "attackData.attackerUuid");
    if (attackerUuid) {
      const onClick = (event) => {
        if (event.target.closest(".lancer-damage-flow"))
          clickedAttackerUuid = isCrusher ? attackerUuid : null;
      };
      html.addEventListener("click", onClick, { capture: true });
    }

    if (isCrusher && message.getFlag("lancer", "damageData")) {
      const onClick = (event) => {
        if (!event.target.closest(".lancer-damage-apply")) return;
        const { target } = event.target.closest("[data-target]").dataset;
        const token = fromUuidSync(target);
        const attacker = game.actors.get(message.speaker?.actor);
        // Lancer doesn't let users damage actors that they don't own
        if (attacker && token?.actor?.isOwner && token.actor.system.heat)
          watchHeat(token, attacker);
      };
      html.addEventListener("click", onClick, { capture: true });
    }
  });
}
