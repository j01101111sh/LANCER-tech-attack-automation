import { offerStatuses } from "../apply-statuses.js";
import { STATUS_LIDS, linkStatus } from "../statuses.js";

/** Whether a tech attack is Balance Control Lockout (Chomolungma). */
export function isBalanceControlLockout({ item, data }) {
  // The action has no ID of its own, so its name tells it apart from other
  // actions on the frame
  return (
    item?.system.lid === "mf_chomolungma" &&
    data.action?.name === "Balance Control Lockout"
  );
}

/** Links Prone and Immobilized in the effect of Balance Control Lockout. */
export function applyBalanceControlLockout(state) {
  if (!isBalanceControlLockout(state)) return;

  const { data } = state;
  data.effect = linkStatus(data.effect ?? "", STATUS_LIDS.prone, "Prone");
  data.effect = linkStatus(data.effect, STATUS_LIDS.immobilized, "Immobilized");
  offerStatuses(state, "balanceControlLockout");
}
