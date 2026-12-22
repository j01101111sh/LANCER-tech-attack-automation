import { initAdjacentDamageHooks } from "./actions/adjacent-damage.js";
import { initDataSiphonHooks } from "./actions/data-siphon.js";
import { initSystemCrusherHooks } from "./actions/system-crusher.js";
import { initApplyStatusesHooks } from "./apply-statuses.js";
import { initChatCardHooks } from "./chat-cards.js";
import { initSaveHooks } from "./saves.js";
import {
  initSceneLimitHooks,
  registerSceneLimitSettings,
} from "./scene-limits.js";
import { registerSettings } from "./settings.js";
import { initStatusExpiryHooks } from "./status-expiry.js";
import { registerTechAttackSteps } from "./tech-attack-flow.js";

/* ------------------------------------ */
/* Initialize Module                    */
/* ------------------------------------ */
Hooks.once("init", async function () {
  registerSettings();
  registerSceneLimitSettings();
  console.log("LANCER Tech Attack Automation | Module initialized");
});

// Lancer calls this while it initializes, so it can't wait for "ready"
Hooks.once("lancer.registerFlows", registerTechAttackSteps);

/* ------------------------------------ */
/* When Ready                           */
/* ------------------------------------ */
Hooks.once("ready", function () {
  console.log(
    "LANCER Tech Attack Automation | Ready! Firing up automation hooks.",
  );

  initChatCardHooks();
  initDataSiphonHooks();
  initSystemCrusherHooks();
  initSaveHooks();
  initApplyStatusesHooks();
  initAdjacentDamageHooks();
  initStatusExpiryHooks();
  initSceneLimitHooks();
});
