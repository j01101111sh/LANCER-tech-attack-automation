import { addCardFlags } from "../chat-cards.js";
import { localize } from "../i18n.js";
import {
  chooseSpace,
  confirmPlacement,
  findClosest,
  getSpaces,
  listFreePositions,
  overlaps,
} from "../placement.js";
import { MODULE_ID, isAutomationEnabled } from "../settings.js";
import { getInvadeKey } from "./invades.js";

const KEY = "celestialShackles";

/** How far from the marked space the target can end up if it is taken, in spaces. */
const MAX_RANGE = 3;

/**
 * The flag on the attack's card with where the target was when it was hit: the
 * token's position, and the `spaces` that it occupied. This can't be found out later,
 * because the target may have moved.
 */
const SHACKLED_AT = "shackledAt";

/** Saves where the target is on the card that is about to be printed, on a hit. */
export function rememberShackledSpace(state) {
  if (getInvadeKey(state) !== KEY || !isAutomationEnabled(KEY)) return;
  const target = state.data.hit_results.find(({ hit }) => hit)?.target.document;
  if (!target) return;

  const { x, y, elevation } = target;
  const spaces = getSpaces(target);
  const origin = { x, y, elevation };
  addCardFlags(state.actor, {
    [SHACKLED_AT]: { origin, spaces },
    // There is nothing to choose for small targets
    ...(spaces.length === 1 && { markData: { space: spaces[0], origin } }),
  });
}

/** Whether the target occupied several spaces, so the attacker has to choose one. */
export function hasSpaceChoice(message) {
  return message.getFlag(MODULE_ID, SHACKLED_AT)?.spaces.length > 1;
}

/** Lets the attacker choose which space to mark. See `MARKS` in `scripts/marks.js`. */
export async function chooseShackledSpace(message) {
  const { origin, spaces } = message.getFlag(MODULE_ID, SHACKLED_AT);
  const [{ uuid }] = message
    .getFlag("lancer", "attackData.targets")
    .filter(({ hit }) => hit);
  // Only the spaces of the scene that is shown can be clicked
  const target = await fromUuid(uuid);
  if (!target?.object)
    return { warnings: [{ key: "notifications.targetNotOnScene" }] };

  const space = await chooseSpace(target.parent.grid, spaces);
  return space ? { data: { space, origin } } : {};
}

/**
 * Plans the teleport back to the marked space. See `TOKEN_MOVES` in
 * `scripts/token-moves.js`.
 */
export async function planShacklesTeleport(
  message,
  [target],
  { space, origin },
) {
  const { name } = target;
  if (!space) return { warnings: [{ key: "celestialShackles.noSpace" }] };
  if (overlaps(getSpaces(target), [space]))
    return {
      warnings: [{ key: "celestialShackles.stillThere", data: { name } }],
    };

  const positions = listFreePositions(target, [space], MAX_RANGE);
  const closest = positions.filter(({ range }) => range === positions[0].range);
  const isFree = positions[0]?.range === 0;
  const placed = await confirmPlacement(
    [{ token: target, positions, position: findClosest(closest, origin) }],
    {
      title: localize("settings.celestialShackles.name"),
      texts: [
        localize(
          isFree ? "celestialShackles.hint" : "celestialShackles.occupied",
          { name },
        ),
      ],
    },
  );
  if (!placed) return {};
  const [{ position }] = placed;
  return {
    moves: [
      {
        uuid: target.uuid,
        action: "teleport",
        waypoints: [
          { x: position.x, y: position.y, elevation: origin.elevation },
        ],
      },
    ],
  };
}
