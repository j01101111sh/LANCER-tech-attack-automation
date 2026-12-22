import { offerAdjacentDamage } from "./actions/adjacent-damage.js";
import { applyBalanceControlLockout } from "./actions/balance-control-lockout.js";
import {
  clearDataSiphonAttack,
  prepareDataSiphonAttack,
} from "./actions/data-siphon.js";
import { applyEjectPowerCores } from "./actions/eject-power-cores.js";
import { applyFragmentSignal } from "./actions/fragment-signal.js";
import {
  applySystemCrusher,
  registerSystemCrusherSteps,
} from "./actions/system-crusher.js";
import { clearCardFlags } from "./chat-cards.js";
import { registerDamageRollSteps } from "./damage-rolls.js";
import { rollInvadeHeat } from "./invade-heat.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";

const BEFORE_CARD = `${MODULE_ID}.beforeTechAttackCard`;
const AFTER_CARD = `${MODULE_ID}.afterTechAttackCard`;

/**
 * Adds this module's steps to Lancer's tech attack, right before and after it
 * prints the chat card. Unlike the card, the steps know which item and action
 * were used, whatever they are called.
 */
export function registerTechAttackSteps(flowSteps, flows) {
  flowSteps.set(BEFORE_CARD, async (state) => {
    clearCardFlags();
    try {
      if (isAutomationEnabled("balanceControlLockout"))
        applyBalanceControlLockout(state);
      if (isAutomationEnabled("ejectPowerCores")) applyEjectPowerCores(state);
      if (isAutomationEnabled("adjacentDamage")) offerAdjacentDamage(state);
      if (isAutomationEnabled("systemCrusher")) applySystemCrusher(state);
      if (isAutomationEnabled("fragmentSignal")) applyFragmentSignal(state);
      if (isAutomationEnabled("dataSiphon")) prepareDataSiphonAttack(state);
    } catch (error) {
      // An error here would stop the attack before its card is printed
      console.error(
        "Lancer Tech Attack Automation | Automation failed:",
        error,
      );
    }
    return true;
  });
  flowSteps.set(AFTER_CARD, async (state) => {
    clearDataSiphonAttack();
    clearCardFlags();
    try {
      if (isAutomationEnabled("invadeHeat")) await rollInvadeHeat(state);
    } catch (error) {
      // The attack itself is done, so don't report it as failed
      console.error("Lancer Tech Attack Automation | Heat roll failed:", error);
    }
    return true;
  });

  registerDamageRollSteps(flowSteps, flows);
  registerSystemCrusherSteps(flowSteps, flows);

  const techAttack = flows.get("TechAttackFlow");
  techAttack.insertStepBefore("printTechAttackCard", BEFORE_CARD);
  techAttack.insertStepAfter("printTechAttackCard", AFTER_CARD);
}
