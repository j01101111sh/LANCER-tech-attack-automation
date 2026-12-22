import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initDataSiphonHooks } from "../scripts/actions/data-siphon.js";
import { MODULE_ID } from "../scripts/settings.js";
import {
  addActor,
  addTarget,
  setupFoundry,
  techAttack,
} from "./helpers/foundry.js";

const CHOMOLUNGMA = {
  name: "Chomolungma",
  system: { lid: "mf_chomolungma" },
};

/** An invade that puts a mark on its target. */
const marks = (key, lid, name) => ({
  attack: {
    item: { system: { lid } },
    data: { invade: true, action: { name } },
  },
  isAutomated: (message) => message.getFlag(MODULE_ID, "statusEffect") === key,
});

/** An invade that moves tokens. */
const moves = (key, lid, name) => ({
  attack: {
    item: { system: { lid } },
    data: { invade: true, action: { name } },
  },
  isAutomated: (message) => message.getFlag(MODULE_ID, "tokenMove") === key,
});

/** An attack for each automation, and a check for whether it was automated. */
const AUTOMATIONS = {
  fragmentSignal: {
    attack: { data: { invade: true } },
    isAutomated: (message) => message.content.includes("Fragment Signal"),
  },
  ejectPowerCores: {
    attack: {
      item: { system: { lid: "ms_h0r_os_system_upgrade_i" } },
      data: {
        invade: true,
        action: { name: "Eject Power Cores" },
        effect: "Your target becomes Jammed.",
      },
    },
    isAutomated: (message) => message.content.includes("@UUID"),
  },
  adjacentDamage: {
    attack: {
      item: { system: { lid: "ms_h0r_os_system_upgrade_i" } },
      data: { invade: true, action: { name: "Eject Power Cores" } },
    },
    isAutomated: (message) => !!message.getFlag(MODULE_ID, "adjacentDamage"),
  },
  balanceControlLockout: {
    attack: {
      item: CHOMOLUNGMA,
      data: {
        invade: true,
        action: { name: "Balance Control Lockout" },
        effect: "Knock them Prone.",
      },
    },
    isAutomated: (message) => message.content.includes("@UUID"),
  },
  terrify: {
    attack: {
      item: { system: { lid: "ms_hunter_logic_suite" } },
      data: { invade: true, action: { name: "Terrify" }, effect: "Impaired" },
    },
    isAutomated: (message) => message.content.includes("@UUID"),
  },
  logicBomb: {
    attack: {
      item: { system: { lid: "ms_viral_logic_suite" } },
      data: { invade: true, action: { name: "Logic Bomb" }, effect: "Slowed" },
    },
    isAutomated: (message) => message.content.includes("@UUID"),
  },
  smite: {
    attack: {
      item: { system: { lid: "ms_smite" } },
      data: { invade: true, action: { name: "Smite" }, effect: "Stunned" },
    },
    isAutomated: (message) => message.content.includes("@UUID"),
  },
  shrikeCode: marks("shrikeCode", "ms_neurospike", "Shrike Code"),
  mirage: marks("mirage", "ms_neurospike", "Mirage"),
  stalkPrey: marks("stalkPrey", "ms_hunter_logic_suite", "Stalk Prey"),
  banish: marks("banish", "ms_viral_logic_suite", "Banish"),
  moltenPuncture: marks("moltenPuncture", "ms_immolate", "Molten Puncture"),
  jamCockpit: marks("jamCockpit", "t_hacker", "Jam Cockpit"),
  disableLifeSupport: marks(
    "disableLifeSupport",
    "t_hacker",
    "Disable Life Support",
  ),
  hackSlash: marks("hackSlash", "t_hacker", "Hack./Slash"),
  flawPlus: marks("flawPlus", "ms_purifying_code", "FLAW_plus"),
  flawMinus: marks("flawMinus", "ms_purifying_code", "FLAW_minus"),
  sear: {
    attack: {
      item: { system: { lid: "ms_smite" } },
      data: { invade: true, action: { name: "Sear" } },
    },
    isAutomated: (message) => !!message.getFlag(MODULE_ID, "sear"),
  },
  beckon: moves("beckon", "ms_beckoner", "Beckon"),
  ophidianTrek: moves("ophidianTrek", "ms_metafold_carver", "Ophidian Trek"),
  summon: moves("summon", "ms_beckoner", "Summon"),
  puppetSystem: moves(
    "puppetSystem",
    "ms_h0r_os_system_upgrade_i",
    "Puppet System",
  ),
  celestialShackles: marks(
    "celestialShackles",
    "ms_h0r_os_system_upgrade_iii",
    "Celestial Shackles",
  ),
  foldSpace: {
    attack: {
      item: { system: { lid: "ms_metafold_carver" } },
      data: { invade: true, action: { name: "Fold Space" } },
    },
    isAutomated: (message) =>
      message.getFlag(MODULE_ID, "foldSpace") === "ready",
  },
  dimensionalEmblems: {
    attack: {
      item: { system: { lid: "ms_h0r_os_system_upgrade_iii" } },
      data: { invade: true, action: { name: "Dimensional Emblems" } },
    },
    isAutomated: (message) =>
      message.getFlag(MODULE_ID, "emblems") !== undefined,
  },
  ejectSlag: {
    attack: {
      item: { system: { lid: "ms_immolate" } },
      data: { invade: true, action: { name: "Eject Slag" } },
    },
    isAutomated: (message) => message.getFlag(MODULE_ID, "ejectSlag") === true,
  },
  rollSaves: {
    attack: {
      item: { system: { lid: "ms_smite" } },
      data: {
        invade: true,
        action: { name: "Smite" },
        hit_results: [
          { target: { actor: {}, document: { actor: {} } }, hit: true },
        ],
      },
    },
    isAutomated: (message) => !!message.getFlag(MODULE_ID, "save"),
  },
  systemCrusher: {
    attack: {
      item: CHOMOLUNGMA,
      data: {
        invade: true,
        action: { name: "System Crusher" },
        effect: "Heat",
      },
    },
    isAutomated: (message) => !!message.getFlag(MODULE_ID, "systemCrusher"),
  },
  sceneLimits: {
    attack: {
      item: CHOMOLUNGMA,
      data: {
        invade: true,
        action: { name: "System Crusher" },
        hit_results: [{ target: { actor: {}, document: {} }, hit: true }],
      },
    },
    isAutomated: (message) => !!message.getFlag(MODULE_ID, "sceneLimit"),
  },
  dataSiphon: {
    attack: {},
    isAutomated: (message) =>
      message.getFlag(MODULE_ID, "dataSiphonTargetIds") !== undefined,
  },
};

/** Makes the attack for an automation, and returns whether it was automated. */
async function runsAutomation(key) {
  const { attack, isAutomated } = AUTOMATIONS[key];
  const actor = addActor({ items: [CHOMOLUNGMA] });
  return isAutomated(await techAttack({ actor, ...attack }));
}

beforeEach(() => {
  setupFoundry();
  initDataSiphonHooks();
  addTarget({ id: "enemy" });
});

for (const key of Object.keys(AUTOMATIONS)) {
  test(`${key} is on by default`, async () => {
    assert.equal(await runsAutomation(key), true);
  });

  test(`turning off ${key} leaves the other automations on`, async () => {
    game.settings.set(MODULE_ID, key, false);

    for (const other of Object.keys(AUTOMATIONS))
      // Smite's own setting also turns off its saves
      assert.equal(
        await runsAutomation(other),
        other !== key && !(key === "smite" && other === "rollSaves"),
        other,
      );
  });
}

test("every setting is a world setting that the GM can see", () => {
  for (const config of game.settings.configs.values()) {
    // The rest is data that the module saves
    if (config.type !== Boolean) continue;
    assert.equal(config.scope, "world");
    assert.equal(config.config, true);
    assert.ok(config.name && config.hint);
  }
});
