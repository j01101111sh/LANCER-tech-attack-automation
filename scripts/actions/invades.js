import { offerStatuses } from "../apply-statuses.js";
import { localize } from "../i18n.js";
import { offerSaves } from "../saves.js";
import { isAutomationEnabled } from "../settings.js";
import { STATUS_LIDS, getStatusLink, linkStatus } from "../statuses.js";

const { immobilized, impaired, jammed, prone, slowed, stunned } = STATUS_LIDS;

/** Describes Fragment Signal, which has no text in the Lancer data. */
function getFragmentSignalEffect() {
  const link = (lids, label) =>
    `<strong>${getStatusLink(lids, label) ?? label}</strong>`;
  const effect = localize("fragmentSignal.effect", {
    impaired: link(impaired, localize("fragmentSignal.impaired")),
    slowed: link(slowed, localize("fragmentSignal.slowed")),
  });
  return `<p><strong>${localize("settings.fragmentSignal.name")}</strong></p><p>${effect}</p>`;
}

/**
 * The invades that this module knows. The keys are also used for their settings,
 * and for what the saves, the Apply button and the 1/scene limits do with them.
 *
 * - `lid`: The Lancer ID of the item that has the invade. Without it, the entry
 *   is for basic invades, which are made without an item.
 * - `action`: The name of the invade. Actions have no ID of their own, so this
 *   tells it apart from other actions on the item.
 * - `getEffect`: Returns a description to add to invades that have none.
 * - `statuses`: The statuses to link in the effect, by how it mentions them. It is
 *   empty for invades that put a mark on the target instead.
 *
 * The names of actions and statuses have to match the text of the Lancer data, so
 * they aren't translated.
 */
const INVADES = {
  fragmentSignal: {
    getEffect: getFragmentSignalEffect,
    statuses: {},
  },
  ejectPowerCores: {
    lid: "ms_h0r_os_system_upgrade_i",
    action: "Eject Power Cores",
    statuses: { Jammed: jammed },
  },
  balanceControlLockout: {
    lid: "mf_chomolungma",
    action: "Balance Control Lockout",
    statuses: { Prone: prone, Immobilized: immobilized },
  },
  systemCrusher: {
    lid: "mf_chomolungma",
    action: "System Crusher",
  },
  terrify: {
    lid: "ms_hunter_logic_suite",
    action: "Terrify",
    statuses: { Impaired: impaired },
  },
  logicBomb: {
    lid: "ms_viral_logic_suite",
    action: "Logic Bomb",
    statuses: { Slowed: slowed },
  },
  smite: {
    lid: "ms_smite",
    action: "Smite",
    statuses: { Stunned: stunned },
  },
  shrikeCode: {
    lid: "ms_neurospike",
    action: "Shrike Code",
    statuses: {},
  },
  mirage: {
    lid: "ms_neurospike",
    action: "Mirage",
    statuses: {},
  },
  stalkPrey: {
    lid: "ms_hunter_logic_suite",
    action: "Stalk Prey",
    statuses: {},
  },
  banish: {
    lid: "ms_viral_logic_suite",
    action: "Banish",
    statuses: {},
  },
  moltenPuncture: {
    lid: "ms_immolate",
    action: "Molten Puncture",
    statuses: {},
  },
  jamCockpit: {
    lid: "t_hacker",
    action: "Jam Cockpit",
    statuses: {},
  },
  disableLifeSupport: {
    lid: "t_hacker",
    action: "Disable Life Support",
    statuses: {},
  },
  hackSlash: {
    lid: "t_hacker",
    action: "Hack./Slash",
    statuses: {},
  },
  flawPlus: {
    lid: "ms_purifying_code",
    action: "FLAW_plus",
    statuses: {},
  },
  flawMinus: {
    lid: "ms_purifying_code",
    action: "FLAW_minus",
    statuses: {},
  },
  sear: {
    lid: "ms_smite",
    action: "Sear",
  },
  beckon: {
    lid: "ms_beckoner",
    action: "Beckon",
  },
  ophidianTrek: {
    lid: "ms_metafold_carver",
    action: "Ophidian Trek",
  },
  summon: {
    lid: "ms_beckoner",
    action: "Summon",
  },
  puppetSystem: {
    lid: "ms_h0r_os_system_upgrade_i",
    action: "Puppet System",
  },
  celestialShackles: {
    lid: "ms_h0r_os_system_upgrade_iii",
    action: "Celestial Shackles",
    statuses: {},
  },
  foldSpace: {
    lid: "ms_metafold_carver",
    action: "Fold Space",
  },
  dimensionalEmblems: {
    lid: "ms_h0r_os_system_upgrade_iii",
    action: "Dimensional Emblems",
  },
  ejectSlag: {
    lid: "ms_immolate",
    action: "Eject Slag",
  },
};

/**
 * Finds out which invade a tech attack is.
 * @returns {string|undefined} A key of `INVADES`, if it is one of them.
 */
export function getInvadeKey({ item, data }) {
  if (!item) return data.invade ? "fragmentSignal" : undefined;
  return Object.keys(INVADES).find(
    (key) =>
      INVADES[key].lid === item.system.lid &&
      INVADES[key].action === data.action?.name,
  );
}

/**
 * Links the statuses in the effect of an invade, and offers the saves against them
 * and the button that applies them. An
 * invade without an effect gets its description first, if it has one here.
 */
export function linkInvadeStatuses(state) {
  const key = getInvadeKey(state);
  const { getEffect, statuses } = INVADES[key] ?? {};
  if (!statuses || !isAutomationEnabled(key)) return;

  const { data } = state;
  if (getEffect) {
    if (data.effect) return;

    // There are no hit results if nothing was targeted, or if Lancer's attack
    // automation is off. The attack could still have hit then.
    const hits = data.hit_results ?? [];
    if (hits.length > 0 && !hits.some((h) => h.hit)) return;
    data.effect = getEffect();
  }

  for (const [label, lids] of Object.entries(statuses))
    data.effect = linkStatus(data.effect ?? "", lids, label);
  offerSaves(state, key);
  offerStatuses(state, key);
}
