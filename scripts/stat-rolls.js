import { localize, localizeNotification } from "./i18n.js";
import { findMark, getMarkTitle } from "./marks.js";
import { MODULE_ID, isAutomationEnabled } from "./settings.js";

const BEFORE_WINDOW = `${MODULE_ID}.beforeStatRollWindow`;

/** The texts for the stats to roll with, by the stat's key in Lancer's data. */
const STATS = {
  hull: { name: "saves.stats.hull.name", short: "saves.stats.hull.short" },
  agi: { name: "saves.stats.agi.name", short: "saves.stats.agi.short" },
  sys: { name: "saves.stats.sys.name", short: "saves.stats.sys.short" },
  eng: { name: "saves.stats.eng.name", short: "saves.stats.eng.short" },
};

/** Lancer's stat roll. Set while Lancer initializes. */
let StatRollFlow = null;

/**
 * Adds a step to Lancer's stat roll that runs before its window opens. It adds the
 * Difficulty of the saves that this module rolls. For other rolls, it reminds the
 * user, because Lancer doesn't say if they are checks or saves.
 */
export function registerStatRolls(flowSteps, flows) {
  flowSteps.set(BEFORE_WINDOW, async ({ actor, data }) => {
    try {
      if (data.addedDifficulty !== undefined)
        data.acc_diff.base.difficulty += data.addedDifficulty;
      else if (getSaveDifficulty(actor) > 0)
        ui.notifications.warn(
          localizeNotification(getMarkTitle("disableLifeSupport"), {
            key: "marks.saveDifficulty",
            data: { name: actor.name },
          }),
        );
    } catch (error) {
      // An error here would stop the roll
      console.error(
        "Lancer Tech Attack Automation | Difficulty failed:",
        error,
      );
    }
    return true;
  });

  StatRollFlow = flows.get("StatRollFlow");
  StatRollFlow.insertStepBefore("showStatRollHUD", BEFORE_WINDOW);
}

/** The Difficulty that an actor has on all saves. */
function getSaveDifficulty(actor) {
  return isAutomationEnabled("disableLifeSupport") &&
    findMark(actor, "disableLifeSupport")
    ? 1
    : 0;
}

/** The translated name of a stat. */
export function getStatName(stat) {
  return localize(STATS[stat].name);
}

/**
 * Opens Lancer's window for a check or save, and rolls it.
 * @param {Actor} actor - The character that rolls.
 * @param {object} options
 * @param {string} options.title - The translated name of what the roll is for.
 * @param {string} options.stat - A key of `STATS`.
 * @param {boolean} [options.isSave] - Whether it is a save instead of a check.
 * @returns {Promise<number|null>} The total, or null if the user closes the window.
 */
export async function rollStat(actor, { title, stat, isSave = false }) {
  const flow = new StatRollFlow(actor, {
    title: localize("saves.rollTitle", {
      invade: title,
      stat: localize(STATS[stat].short),
    }),
    path: `system.${stat}`,
  });
  // Lancer's constructor drops data that it doesn't know
  flow.state.data.addedDifficulty = isSave ? getSaveDifficulty(actor) : 0;
  // This is false if the user closes the window
  if (!(await flow.begin())) return null;

  // Don't give away the result while Dice So Nice still shows the dice
  const card = game.dice3d && game.messages.contents.at(-1);
  if (card) await game.dice3d.waitFor3DAnimationByMessageID(card.id);
  return flow.state.data.result.roll.total;
}
