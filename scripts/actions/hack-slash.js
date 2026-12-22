import { localizeNotification } from "../i18n.js";
import { findMark, getMarkTitle } from "../marks.js";
import { isAutomationEnabled } from "../settings.js";
import { STATUS_LIDS, hasStatus } from "../statuses.js";

/** Reminds a character that Hack./Slash stops it from making tech attacks. */
export function warnAboutHackSlash({ actor }) {
  if (!isAutomationEnabled("hackSlash") || !findMark(actor, "hackSlash"))
    return;
  ui.notifications.warn(
    localizeNotification(getMarkTitle("hackSlash"), {
      key: "marks.noTechActions",
      data: { name: actor.name },
    }),
  );
}

/** Ends Hack./Slash when its target is Shut Down. */
export function initHackSlashHooks() {
  Hooks.on("createActiveEffect", async (effect) => {
    // Only one client should do this, and GMs can edit every actor
    if (!game.users.activeGM?.isSelf || !isAutomationEnabled("hackSlash"))
      return;
    const actor = effect.parent;
    // Items can have effects too, but not this mark
    const mark = actor?.statuses && findMark(actor, "hackSlash");
    if (mark && hasStatus(actor, STATUS_LIDS.shutDown)) await mark.delete();
  });
}
