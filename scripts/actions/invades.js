import { offerStatuses } from "../apply-statuses.js";
import { offerSaves } from "../saves.js";
import { isAutomationEnabled } from "../settings.js";
import { STATUS_LIDS, linkStatus } from "../statuses.js";

const { immobilized, impaired, jammed, prone, slowed, stunned } = STATUS_LIDS;

/**
 * The invades that this module knows. The keys are also used for their settings,
 * and for what the saves, the Apply button and the 1/scene limits do with them.
 *
 * - `lid`: The Lancer ID of the item that has the invade. Without it, the entry
 *   is for basic invades, which are made without an item.
 * - `action`: The name of the invade. Actions have no ID of their own, so this
 *   tells it apart from other actions on the item.
 * - `effect`: A description to add to invades that have none.
 * - `statuses`: The statuses to link in the effect, by how it mentions them.
 */
const INVADES = {
  fragmentSignal: {
    effect:
      "<p><strong>Fragment Signal</strong></p><p>You feed false targeting data, phantom enemies, and rogue code into the target. They become <strong>Impaired</strong> and <strong>Slowed</strong> until the end of their next turn.</p>",
    statuses: { Impaired: impaired, Slowed: slowed },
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
  const { effect, statuses } = INVADES[key] ?? {};
  if (!statuses || !isAutomationEnabled(key)) return;

  const { data } = state;
  if (effect) {
    if (data.effect) return;

    // There are no hit results if nothing was targeted, or if Lancer's attack
    // automation is off. The attack could still have hit then.
    const hits = data.hit_results ?? [];
    if (hits.length > 0 && !hits.some((h) => h.hit)) return;
    data.effect = effect;
  }

  for (const [label, lids] of Object.entries(statuses))
    data.effect = linkStatus(data.effect ?? "", lids, label);
  offerSaves(state, key);
  offerStatuses(state, key);
}
