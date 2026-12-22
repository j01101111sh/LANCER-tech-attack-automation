import { STATUS_LIDS, getStatusLink } from "../statuses.js";

/** Adds the effect of Fragment Signal to basic invades, which have none. */
export function applyFragmentSignal({ item, data }) {
  // Only basic tech attacks are made without an item
  if (item || !data.invade || data.effect) return;

  const impaired =
    getStatusLink(STATUS_LIDS.impaired, "Impaired") ??
    "<strong>Impaired</strong>";
  const slowed =
    getStatusLink(STATUS_LIDS.slowed, "Slowed") ?? "<strong>Slowed</strong>";

  data.effect = `<p><strong>Fragment Signal</strong></p><p>You feed false targeting data, phantom enemies, and rogue code into the target. They become ${impaired} and ${slowed} until the end of their next turn.</p>`;
}
