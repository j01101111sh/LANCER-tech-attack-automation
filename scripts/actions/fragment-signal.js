import { offerStatuses } from "../apply-statuses.js";
import { STATUS_LIDS, getStatusLink } from "../statuses.js";

/** Adds the effect of Fragment Signal to basic invades, which have none. */
export function applyFragmentSignal(state) {
  const { item, data } = state;
  // Only basic tech attacks are made without an item
  if (item || !data.invade || data.effect) return;

  // There are no hit results if nothing was targeted, or if Lancer's attack
  // automation is off. The attack could still have hit then.
  const hits = data.hit_results ?? [];
  if (hits.length > 0 && !hits.some((h) => h.hit)) return;

  const impaired =
    getStatusLink(STATUS_LIDS.impaired, "Impaired") ??
    "<strong>Impaired</strong>";
  const slowed =
    getStatusLink(STATUS_LIDS.slowed, "Slowed") ?? "<strong>Slowed</strong>";

  data.effect = `<p><strong>Fragment Signal</strong></p><p>You feed false targeting data, phantom enemies, and rogue code into the target. They become ${impaired} and ${slowed} until the end of their next turn.</p>`;
  offerStatuses(state, "fragmentSignal");
}
