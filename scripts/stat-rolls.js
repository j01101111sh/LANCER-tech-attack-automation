import { localize } from "./i18n.js";

/** The texts for the stats to roll with, by the stat's key in Lancer's data. */
const STATS = {
  hull: { name: "saves.stats.hull.name", short: "saves.stats.hull.short" },
  agi: { name: "saves.stats.agi.name", short: "saves.stats.agi.short" },
  sys: { name: "saves.stats.sys.name", short: "saves.stats.sys.short" },
  eng: { name: "saves.stats.eng.name", short: "saves.stats.eng.short" },
};

/** Lancer's stat roll. Set while Lancer initializes. */
let StatRollFlow = null;

export function registerStatRolls(flows) {
  StatRollFlow = flows.get("StatRollFlow");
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
 * @returns {Promise<number|null>} The total, or null if the user closes the window.
 */
export async function rollStat(actor, { title, stat }) {
  const flow = new StatRollFlow(actor, {
    title: localize("saves.rollTitle", {
      invade: title,
      stat: localize(STATS[stat].short),
    }),
    path: `system.${stat}`,
  });
  // This is false if the user closes the window
  if (!(await flow.begin())) return null;

  // Don't give away the result while Dice So Nice still shows the dice
  const card = game.dice3d && game.messages.contents.at(-1);
  if (card) await game.dice3d.waitFor3DAnimationByMessageID(card.id);
  return flow.state.data.result.roll.total;
}
