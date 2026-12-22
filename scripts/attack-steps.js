import { warnAboutInvisibility } from "./actions/invisibility.js";
import { rollShrikeCodeHeat } from "./actions/shrike-code.js";
import { MODULE_ID } from "./settings.js";

const BEFORE_WINDOW = `${MODULE_ID}.beforeAttackWindow`;
const BEFORE_ROLL = `${MODULE_ID}.beforeAttackRoll`;

/** Lancer's flows for every kind of attack. */
const ATTACK_FLOWS = ["BasicAttackFlow", "WeaponAttackFlow", "TechAttackFlow"];

/**
 * Adds this module's steps to all of Lancer's attacks. One runs before the attack
 * window opens. The other runs after it is confirmed, so not for attacks that are
 * canceled, and before the roll.
 */
export function registerAttackSteps(flowSteps, flows) {
  flowSteps.set(BEFORE_WINDOW, async (state) => {
    try {
      warnAboutInvisibility(state);
    } catch (error) {
      // An error here would stop the attack
      console.error("Lancer Tech Attack Automation | Warning failed:", error);
    }
    return true;
  });
  flowSteps.set(BEFORE_ROLL, async (state) => {
    try {
      await rollShrikeCodeHeat(state);
    } catch (error) {
      // An error here would stop the attack
      console.error("Lancer Tech Attack Automation | Heat roll failed:", error);
    }
    return true;
  });
  for (const name of ATTACK_FLOWS) {
    const flow = flows.get(name);
    flow.insertStepBefore("showAttackHUD", BEFORE_WINDOW);
    flow.insertStepBefore("rollAttacks", BEFORE_ROLL);
  }
}
