import { isCorrection } from "./movement.js";
import { MODULE_ID } from "./settings.js";
import { isCharacter } from "./tokens.js";

/**
 * The flag on the scene regions that this module makes: the `key` of the invade in
 * `INVADES`, the `attackerUuid`, the `messageId` of the attack's card, and more data
 * that depends on the invade.
 */
const AREA = "area";

/**
 * Draws grid spaces as a region that everyone can see. Only for GMs.
 * @param {Scene} scene
 * @param {object[]} spaces
 * @param {object} options
 * @param {string} options.name - The translated name of the region.
 * @param {string} options.color
 * @param {object} options.data - What to save on it. See `AREA`.
 * @param {object[]} [options.behaviors] - Foundry's behaviors for the region.
 * @returns {Promise<RegionDocument>}
 */
export async function createArea(
  scene,
  spaces,
  { name, color, data, behaviors = [] },
) {
  const [region] = await scene.createEmbeddedDocuments("Region", [
    {
      name,
      color,
      shapes: spaces.map((space) => ({
        type: "polygon",
        points: scene.grid.getVertices(space).flatMap(({ x, y }) => [x, y]),
      })),
      behaviors,
      visibility: CONST.REGION_VISIBILITY.ALWAYS,
      flags: { [MODULE_ID]: { [AREA]: data } },
    },
  ]);
  return region;
}

/** The data on a region that this module made. */
export function getAreaData(region) {
  return region.getFlag(MODULE_ID, AREA);
}

/** Saves more data on a region that this module made. Only for GMs. */
export async function updateAreaData(region, changes) {
  await region.setFlag(MODULE_ID, AREA, { ...getAreaData(region), ...changes });
}

/** Finds the regions of an invade, on one scene or on all of them. */
export function findAreas(key, scenes = game.scenes) {
  return [...scenes].flatMap(({ regions }) =>
    regions.filter((region) => getAreaData(region)?.key === key),
  );
}

/**
 * Calls a function on the GM's client whenever a character went into regions of an
 * invade, even if it left them again.
 * @param {string} key - The invade's key in `INVADES`.
 * @param {Function} callback - Gets the token and the regions.
 */
export function onAreaEntered(key, callback) {
  Hooks.on("moveToken", async (token, movement, operation) => {
    // Only one client should do this, and only GMs can change regions
    if (!game.users.activeGM?.isSelf) return;
    if (!token.actor || !isCharacter(token.actor)) return;
    if (isCorrection(movement, operation)) return;
    try {
      const entered = findAreas(key, [token.parent]).filter((region) =>
        hasEntered(token, movement, region),
      );
      if (entered.length > 0) await callback(token, entered);
    } catch (error) {
      console.error("Lancer Tech Attack Automation | Area failed:", error);
    }
  });
}

function hasEntered(token, { origin, passed }, region) {
  // Lancer's version of this takes every space of large tokens into account
  return token
    .segmentizeRegionMovementPath(region, [origin, ...passed.waypoints])
    .some(({ type }) => type === CONST.REGION_MOVEMENT_SEGMENTS.ENTER);
}
