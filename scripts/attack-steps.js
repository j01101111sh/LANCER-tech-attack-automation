import { rollShrikeCodeHeat } from "./actions/shrike-code.js";
import { MODULE_ID } from "./settings.js";

const BEFORE_ROLL = `${MODULE_ID}.beforeAttackRoll`;

/** Lancer's flows for every kind of attack. */
const ATTACK_FLOWS = ["BasicAttackFlow", "WeaponAttackFlow", "TechAttackFlow"];

/**
 * Adds this module's step to all of Lancer's attacks. It runs after the attack
 * window is confirmed, so not for attacks that are canceled, and before the roll.
 */
export function registerAttackSteps(flowSteps, flows) {
  flowSteps.set(BEFORE_ROLL, async (state) => {
    try {
      await rollShrikeCodeHeat(state);
    } catch (error) {
      // An error here would stop the attack
      console.error("Lancer Tech Attack Automation | Heat roll failed:", error);
    }
    return true;
  });
  for (const name of ATTACK_FLOWS)
    flows.get(name).insertStepBefore("rollAttacks", BEFORE_ROLL);
}
