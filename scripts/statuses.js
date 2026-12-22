const STATUS_PACK = "world.status-items";

/**
 * Lancer IDs of the statuses this module uses. Some have had several IDs, depending on
 * the version of the core data that the world imported.
 */
export const STATUS_LIDS = {
  immobilized: ["immobilized"],
  impaired: ["impaired"],
  jammed: ["jammed"],
  prone: ["prone"],
  shutDown: ["shutdown", "shut down", "shut-down"],
  slowed: ["slow", "slowed"],
  stunned: ["stunned"],
};

/** Finds a status in the world's compendium. */
function findStatus(lids) {
  return game.packs
    .get(STATUS_PACK)
    ?.index.find((e) => lids.includes(e.system?.lid));
}

/**
 * Finds the ID to apply a status with. It is the one in the world's compendium,
 * so the result is the same as dragging the status onto a token. Lancer also has
 * its own copy of each status, for worlds that don't have them in a compendium.
 * @param {string[]} lids - The status's possible Lancer IDs.
 */
export function getStatusId(lids) {
  return findStatus(lids)?.system.lid ?? lids[0];
}

/** Whether an actor has a status. */
export function hasStatus(actor, lids) {
  return lids.some((lid) => actor.statuses.has(lid));
}

/**
 * Creates a drag-and-drop link to a status in the world's compendium.
 * @param {string[]} lids - The status's possible Lancer IDs.
 * @param {string} label - The text of the link.
 * @returns {string|null} The link, or null if the world doesn't have the status.
 */
export function getStatusLink(lids, label) {
  const entry = findStatus(lids);
  if (!entry) {
    console.warn(
      `Lancer Tech Attack Automation | No status with ID ${lids.join(" or ")} in ${STATUS_PACK}`,
    );
    return null;
  }
  return `@UUID[Compendium.${STATUS_PACK}.Item.${entry._id}]{${label}}`;
}

/**
 * Links the first mention of a status in some text. The label has to match how the
 * Lancer data mentions the status, so it isn't translated. The text is unchanged if it
 * doesn't mention the status, or if the world doesn't have it.
 */
export function linkStatus(text, lids, label) {
  if (!text.includes(label)) return text;
  return text.replace(label, getStatusLink(lids, label) ?? label);
}
