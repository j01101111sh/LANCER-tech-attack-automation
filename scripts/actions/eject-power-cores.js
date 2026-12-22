import { STATUS_LIDS, linkStatus } from "../statuses.js";

/** Links Jammed in the effect of Eject Power Cores (H0R_OS System Upgrade I). */
export function applyEjectPowerCores({ item, data }) {
  // The action has no ID of its own, so its name tells it apart from the item's
  // other invade
  if (
    item?.system.lid !== "ms_h0r_os_system_upgrade_i" ||
    data.action?.name !== "Eject Power Cores"
  )
    return;

  data.effect = linkStatus(data.effect ?? "", STATUS_LIDS.jammed, "Jammed");
}
