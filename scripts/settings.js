export const MODULE_ID = "lancer-tech-attack-automation";

/**
 * The world settings that turn each automation on or off, by key. All are on by
 * default.
 */
const AUTOMATIONS = {
  fragmentSignal: {
    name: "Fragment Signal",
    hint: "Add the description of Fragment Signal, with links to its statuses, to basic invades.",
  },
  ejectPowerCores: {
    name: "Eject Power Cores",
    hint: "Link the Jammed status in the effect of Eject Power Cores.",
  },
  adjacentDamage: {
    name: "Eject Power Cores damage",
    hint: "Add a button to Eject Power Cores that deals 2 energy damage to the characters adjacent to the target.",
  },
  balanceControlLockout: {
    name: "Balance Control Lockout",
    hint: "Link the Prone and Immobilized statuses in the effect of Balance Control Lockout.",
  },
  systemCrusher: {
    name: "System Crusher",
    hint: "Raise the heat of System Crusher to 4, and offer its 4 burn when that heat takes the target over its Heat Cap.",
  },
  terrify: {
    name: "Terrify",
    hint: "Link the Impaired status in the effect of Terrify.",
  },
  logicBomb: {
    name: "Logic Bomb",
    hint: "Link the Slowed status in the effect of Logic Bomb.",
  },
  smite: {
    name: "Smite",
    hint: "Link the Stunned status in the effect of Smite.",
  },
  rollSaves: {
    name: "Roll saves",
    hint: "Add buttons to Logic Bomb and Smite that roll the Systems saves of the characters they affect. An invade whose own setting is off doesn't get them.",
  },
  applyStatuses: {
    name: "Apply statuses button",
    hint: "Add a button that applies the statuses of the invades above to the targets that were hit. An invade whose own setting is off doesn't get the button. Logic Bomb and Smite only get it while Roll saves is on, for characters that failed.",
  },
  expireStatuses: {
    name: "Expire statuses",
    hint: "Remove the statuses that the button above applied at the end of the target's next turn. Slowed from Logic Bomb ends when the target ends a turn away from other characters. Prone stays until it is removed by hand.",
  },
  sceneLimits: {
    name: "Track 1/scene limits",
    hint: "Warn when Eject Power Cores, System Crusher, Smite or the Immobilized of Balance Control Lockout is used on the same character again in a scene. The attack can still be made.",
  },
  dataSiphon: {
    name: "Data Siphon",
    hint: "Add a button that scans hostile targets to tech attacks made by characters with the Data Siphon trait.",
  },
  invadeHeat: {
    name: "Roll invade heat",
    hint: "Roll the heat of an invade when it hits, and post Lancer's damage card. Applying the heat is still a click on that card.",
  },
};

export function registerSettings() {
  for (const [key, { name, hint }] of Object.entries(AUTOMATIONS)) {
    game.settings.register(MODULE_ID, key, {
      name,
      hint,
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
 * @param {string} key - The automation's key in `AUTOMATIONS`.
 */
export function isAutomationEnabled(key) {
  return game.settings.get(MODULE_ID, key);
}
