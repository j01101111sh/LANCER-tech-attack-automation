export const MODULE_ID = "lancer-tech-attack-automation";

/** The hook that runs on the GM's client when a scene in the story ends. */
export const SCENE_END = `${MODULE_ID}.sceneEnd`;

/**
 * The world settings that turn each automation on or off. All are on by default.
 * Their names and hints are under `settings` in `lang/en.json`.
 */
const AUTOMATIONS = [
  "fragmentSignal",
  "ejectPowerCores",
  "adjacentDamage",
  "balanceControlLockout",
  "systemCrusher",
  "terrify",
  "logicBomb",
  "smite",
  "shrikeCode",
  "mirage",
  "stalkPrey",
  "banish",
  "moltenPuncture",
  "jamCockpit",
  "disableLifeSupport",
  "hackSlash",
  "flawPlus",
  "flawMinus",
  "sear",
  "beckon",
  "ophidianTrek",
  "summon",
  "puppetSystem",
  "celestialShackles",
  "foldSpace",
  "dimensionalEmblems",
  "ejectSlag",
  "rollSaves",
  "applyStatuses",
  "expireStatuses",
  "sceneLimits",
  "dataSiphon",
  "invadeHeat",
];

export function registerSettings() {
  for (const key of AUTOMATIONS) {
    game.settings.register(MODULE_ID, key, {
      // Foundry translates these when it shows them
      name: `${MODULE_ID}.settings.${key}.name`,
      hint: `${MODULE_ID}.settings.${key}.hint`,
      scope: "world",
      config: true,
      type: Boolean,
      default: true,
    });
  }
}

/**
 * Whether an automation is turned on. Check this when the automation runs, so
 * that changes apply without a reload.
 * @param {string} key - One of `AUTOMATIONS`.
 */
export function isAutomationEnabled(key) {
  return game.settings.get(MODULE_ID, key);
}
