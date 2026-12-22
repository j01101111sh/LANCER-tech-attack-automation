import { offerStatuses } from "../apply-statuses.js";
import { STATUS_LIDS, linkStatus } from "../statuses.js";

/** Whether a tech attack is Eject Power Cores (H0R_OS System Upgrade I). */
export function isEjectPowerCores({ item, data }) {
  // The action has no ID of its own, so its name tells it apart from the item's
  // other invade
  return (
    item?.system.lid === "ms_h0r_os_system_upgrade_i" &&
    data.action?.name === "Eject Power Cores"
  );
}

/** Links Jammed in the effect of Eject Power Cores. */
export function applyEjectPowerCores(state) {
  if (!isEjectPowerCores(state)) return;

  const { data } = state;
  data.effect = linkStatus(data.effect ?? "", STATUS_LIDS.jammed, "Jammed");
  offerStatuses(state, "ejectPowerCores");
}
