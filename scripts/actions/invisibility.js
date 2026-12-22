import { localizeNotification } from "../i18n.js";
import { findMark, getMarkData, getMarkTitle } from "../marks.js";
import { isAutomationEnabled } from "../settings.js";

/** The marks that make their target treat one character as Invisible. */
const INVISIBILITY_MARKS = ["mirage", "stalkPrey"];

/**
 * Reminds the user before the roll that the attacker treats one of its targets as
 * Invisible. Lancer doesn't roll the chance to miss by itself.
 */
export function warnAboutInvisibility({ actor }) {
  for (const key of INVISIBILITY_MARKS) {
    const mark = isAutomationEnabled(key) && findMark(actor, key);
    if (!mark) continue;

    // Without a chosen character, it is the attacker who used the invade
    const { attackerUuid, invisibleUuid = attackerUuid } = getMarkData(mark);
    for (const target of game.user.targets)
      if (target.actor?.uuid === invisibleUuid)
        ui.notifications.warn(
          localizeNotification(getMarkTitle(key), {
            key: "marks.invisible",
            data: { attacker: actor.name, name: target.name },
          }),
        );
  }
}
