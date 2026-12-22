import { offerAdjacentDamage } from "./actions/adjacent-damage.js";
import { rememberShackledSpace } from "./actions/celestial-shackles.js";
import {
  clearDataSiphonAttack,
  prepareDataSiphonAttack,
} from "./actions/data-siphon.js";
import { offerEmblems } from "./actions/dimensional-emblems.js";
import { offerSlag } from "./actions/eject-slag.js";
import { offerFoldSpace } from "./actions/fold-space.js";
import { warnAboutHackSlash } from "./actions/hack-slash.js";
import { linkInvadeStatuses } from "./actions/invades.js";
import { offerSear } from "./actions/sear.js";
import {
  applySystemCrusher,
  registerSystemCrusherSteps,
} from "./actions/system-crusher.js";
import { registerAttackSteps } from "./attack-steps.js";
import { clearCardFlags } from "./chat-cards.js";
import { registerDamageRollSteps } from "./damage-rolls.js";
import { rollInvadeHeat } from "./invade-heat.js";
import { recordSceneLimit, warnAboutSceneLimit } from "./scene-limits.js";
import { rollInvadeSelfDamage } from "./self-damage.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";
import { registerStatRolls } from "./stat-rolls.js";
import { offerTokenMove } from "./token-moves.js";

const BEFORE_WINDOW = `${MODULE_ID}.beforeTechAttackWindow`;
const BEFORE_CARD = `${MODULE_ID}.beforeTechAttackCard`;
const AFTER_CARD = `${MODULE_ID}.afterTechAttackCard`;

/**
 * Adds this module's steps to Lancer's tech attack, before its attack window opens
 * and right before and after it prints the chat card. Unlike the card, the steps
 * know which item and action were used, whatever they are called.
 */
export function registerTechAttackSteps(flowSteps, flows) {
  flowSteps.set(BEFORE_WINDOW, async (state) => {
    try {
      warnAboutHackSlash(state);
      if (isAutomationEnabled("sceneLimits")) warnAboutSceneLimit(state);
    } catch (error) {
      // An error here would stop the attack
      console.error("Lancer Tech Attack Automation | Warning failed:", error);
    }
    return true;
  });
  flowSteps.set(BEFORE_CARD, async (state) => {
    clearCardFlags();
    try {
      linkInvadeStatuses(state);
      if (isAutomationEnabled("adjacentDamage")) offerAdjacentDamage(state);
      if (isAutomationEnabled("systemCrusher")) applySystemCrusher(state);
      offerSear(state);
      offerTokenMove(state);
      rememberShackledSpace(state);
      offerFoldSpace(state);
      offerEmblems(state);
      offerSlag(state);
      // After the statuses are linked, because the warning can mention them too
      if (isAutomationEnabled("sceneLimits")) recordSceneLimit(state);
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
    try {
      await rollInvadeSelfDamage(state);
    } catch (error) {
      console.error(
        "Lancer Tech Attack Automation | Self damage roll failed:",
        error,
      );
    }
    return true;
  });

  registerDamageRollSteps(flowSteps, flows);
  registerSystemCrusherSteps(flowSteps, flows);
  registerStatRolls(flowSteps, flows);
  registerAttackSteps(flowSteps, flows);

  const techAttack = flows.get("TechAttackFlow");
  techAttack.insertStepBefore("showAttackHUD", BEFORE_WINDOW);
  techAttack.insertStepBefore("printTechAttackCard", BEFORE_CARD);
  techAttack.insertStepAfter("printTechAttackCard", AFTER_CARD);
}
