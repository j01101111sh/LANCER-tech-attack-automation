const STATUS_PACK = "world.status-items";

/**
 * Lancer IDs of the statuses this module links. Slowed has had two IDs,
 * depending on the version of the core data that the world imported.
 */
export const STATUS_LIDS = {
  immobilized: ["immobilized"],
  impaired: ["impaired"],
  jammed: ["jammed"],
  prone: ["prone"],
  slowed: ["slow", "slowed"],
};

/**
 * Creates a drag-and-drop link to a status in the world's compendium.
 * @param {string[]} lids - The status's possible Lancer IDs.
 * @param {string} label - The text of the link.
 * @returns {string|null} The link, or null if the world doesn't have the status.
 */
export function getStatusLink(lids, label) {
  const entry = game.packs
    .get(STATUS_PACK)
    ?.index.find((e) => lids.includes(e.system?.lid));
  if (!entry) {
    console.warn(
      `Lancer Tech Attack Automation | No status with ID ${lids.join(" or ")} in ${STATUS_PACK}`,
    );
    return null;
  }
  return `@UUID[Compendium.${STATUS_PACK}.Item.${entry._id}]{${label}}`;
}

/**
 * Links the first mention of a status in some text. The text is unchanged if it
 * doesn't mention the status, or if the world doesn't have it.
 */
export function linkStatus(text, lids, label) {
  if (!text.includes(label)) return text;
  return text.replace(label, getStatusLink(lids, label) ?? label);
}
