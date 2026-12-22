import { applyBalanceControlLockout } from "./actions/balance-control-lockout.js";
import {
  clearDataSiphonAttack,
  prepareDataSiphonAttack,
} from "./actions/data-siphon.js";
import { applyEjectPowerCores } from "./actions/eject-power-cores.js";
import { applyFragmentSignal } from "./actions/fragment-signal.js";

const BEFORE_CARD = "lancer-tech-attack-automation.beforeTechAttackCard";
const AFTER_CARD = "lancer-tech-attack-automation.afterTechAttackCard";

/**
 * Adds this module's steps to Lancer's tech attack, right before and after it
 * prints the chat card. Unlike the card, the steps know which item and action
 * were used, whatever they are called.
 */
export function registerTechAttackSteps(flowSteps, flows) {
  flowSteps.set(BEFORE_CARD, async (state) => {
    try {
      applyBalanceControlLockout(state);
      applyEjectPowerCores(state);
      applyFragmentSignal(state);
      prepareDataSiphonAttack(state);
    } catch (error) {
      // An error here would stop the attack before its card is printed
      console.error(
        "Lancer Tech Attack Automation | Automation failed:",
        error,
      );
    }
    return true;
  });
  flowSteps.set(AFTER_CARD, async () => {
    clearDataSiphonAttack();
    return true;
  });

  const techAttack = flows.get("TechAttackFlow");
  techAttack.insertStepBefore("printTechAttackCard", BEFORE_CARD);
  techAttack.insertStepAfter("printTechAttackCard", AFTER_CARD);
}
