import { initDataSiphonHooks } from "./actions/data-siphon.js";
import { registerTechAttackSteps } from "./tech-attack-flow.js";

/* ------------------------------------ */
/* Initialize Module                    */
/* ------------------------------------ */
Hooks.once("init", async function () {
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

  initDataSiphonHooks();
});
