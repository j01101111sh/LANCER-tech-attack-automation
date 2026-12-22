import { offerStatuses } from "../apply-statuses.js";
import { STATUS_LIDS, linkStatus } from "../statuses.js";

/** Links Prone and Immobilized in the effect of Balance Control Lockout (Chomolungma). */
export function applyBalanceControlLockout(state) {
  const { item, data } = state;
  // The action has no ID of its own, so its name tells it apart from other
  // actions on the frame
  if (
    item?.system.lid !== "mf_chomolungma" ||
    data.action?.name !== "Balance Control Lockout"
  )
    return;

  data.effect = linkStatus(data.effect ?? "", STATUS_LIDS.prone, "Prone");
  data.effect = linkStatus(data.effect, STATUS_LIDS.immobilized, "Immobilized");
  offerStatuses(state, "balanceControlLockout");
}
