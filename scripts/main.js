import { initAdjacentDamageHooks } from "./actions/adjacent-damage.js";
import { initDataSiphonHooks } from "./actions/data-siphon.js";
import { initDimensionalEmblemHooks } from "./actions/dimensional-emblems.js";
import { initEjectSlagHooks } from "./actions/eject-slag.js";
import { initFoldSpaceHooks } from "./actions/fold-space.js";
import { initHackSlashHooks } from "./actions/hack-slash.js";
import { initMovementDamageHooks } from "./actions/movement-damage.js";
import { initPurifyingCodeHooks } from "./actions/purifying-code.js";
import { initSearHooks } from "./actions/sear.js";
import { initStalkPreyHooks } from "./actions/stalk-prey.js";
import { initSystemCrusherHooks } from "./actions/system-crusher.js";
import { initApplyStatusesHooks } from "./apply-statuses.js";
import { initChatCardHooks } from "./chat-cards.js";
import { initEndCheckHooks } from "./end-checks.js";
import { initMarkHooks } from "./marks.js";
import { initPromptHooks } from "./prompts.js";
import { initSaveHooks } from "./saves.js";
import {
  initSceneLimitHooks,
  registerSceneLimitSettings,
} from "./scene-limits.js";
import { registerSettings } from "./settings.js";
import { initStatusExpiryHooks } from "./status-expiry.js";
import { registerTechAttackSteps } from "./tech-attack-flow.js";
import { initTokenMoveHooks } from "./token-moves.js";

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
  // Questions replace the message's text, so this has to be before what adds to it
  initPromptHooks();
  initSaveHooks();
  initMarkHooks();
  initApplyStatusesHooks();
  initEndCheckHooks();
  initStalkPreyHooks();
  initMovementDamageHooks();
  initHackSlashHooks();
  initPurifyingCodeHooks();
  initSearHooks();
  initTokenMoveHooks();
  initFoldSpaceHooks();
  initDimensionalEmblemHooks();
  initEjectSlagHooks();
  initAdjacentDamageHooks();
  initStatusExpiryHooks();
  initSceneLimitHooks();
});
