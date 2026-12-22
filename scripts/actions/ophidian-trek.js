import { localize } from "../i18n.js";
import {
  confirmPlacement,
  findClosest,
  findTokensIn,
  getRange,
  getSpaces,
  isOnScene,
  listFreePositions,
  overlaps,
} from "../placement.js";
import { MODULE_ID } from "../settings.js";
import { getActiveToken } from "../tokens.js";

const DISTANCE = "1d6+1";

/**
 * Rolls how far the target is teleported, and shows it in chat. The result is saved on
 * the attack's card, so canceling the move doesn't allow another roll.
 */
async function rollDistance(message, target) {
  const saved = message.getFlag(MODULE_ID, "distance");
  if (saved) return saved;

  const roll = await new Roll(DISTANCE).evaluate();
  await roll.toMessage({
    speaker: message.speaker,
    flavor: localize("ophidianTrek.flavor", { name: target.name }),
  });
  await message.setFlag(MODULE_ID, "distance", roll.total);
  return roll.total;
}

/**
 * Finds where the target would be after some distance on the line to the attacker. If
 * the attacker is closer than that, it is the last place before it.
 */
function findEnd(target, attacker, distance) {
  const { grid } = target.parent;
  const start = getSpaces(target);
  const end = getSpaces(attacker);
  // The line between the closest spaces of both
  const pairs = start.flatMap((from) => end.map((to) => ({ from, to })));
  const { from, to } = pairs.reduce((best, pair) =>
    getRange(grid, [pair.from], [pair.to]) <
    getRange(grid, [best.from], [best.to])
      ? pair
      : best,
  );
  const origin = grid.getTopLeftPoint(from);
  const steps = grid
    .getDirectPath([from, to])
    .slice(1, distance + 1)
    .map((space) => {
      // Every space of the target moves as far as the closest one
      const point = grid.getTopLeftPoint(space);
      const { x, y } = target.getSnappedPosition({
        x: target.x + point.x - origin.x,
        y: target.y + point.y - origin.y,
      });
      return { x, y, spaces: getSpaces(target, { x, y }) };
    });
  return steps.filter(({ spaces }) => !overlaps(spaces, end)).at(-1);
}

/** Plans the teleport of Ophidian Trek. See `TOKEN_MOVES` in `scripts/token-moves.js`. */
export async function planOphidianTrek(message, [target]) {
  const attacker = getActiveToken(
    game.actors.get(message.speaker.actor),
  )?.document;
  if (!attacker) return { warnings: [{ key: "tokenMoves.noAttacker" }] };

  const distance = await rollDistance(message, target);
  const end = findEnd(target, attacker, distance);
  if (!end)
    return {
      warnings: [
        { key: "ophidianTrek.alreadyClose", data: { name: target.name } },
      ],
    };

  const { parent: scene } = target;
  const start = getSpaces(target);
  const blockers = findTokensIn(scene, end.spaces, [target]);
  const isFree = blockers.length === 0 && isOnScene(scene, end.spaces);
  // "Directly toward" can be unclear on a grid, so others at the same distance can be
  // chosen, as long as they are closer to the attacker than before
  const goal = getSpaces(attacker);
  const { grid } = scene;
  const length = getRange(grid, start, end.spaces);
  const positions = listFreePositions(target, start, distance).filter(
    ({ range, spaces }) =>
      range === length &&
      getRange(grid, spaces, goal) < getRange(grid, start, goal),
  );
  const placed = await confirmPlacement(
    [
      {
        token: target,
        positions,
        position: isFree ? findClosest(positions, end) : null,
      },
    ],
    {
      title: localize("settings.ophidianTrek.name"),
      texts: [
        localize("ophidianTrek.rolled", { distance }),
        isFree
          ? localize("ophidianTrek.hint")
          : localize("ophidianTrek.blocked", {
              names: blockers.map(({ name }) => name).join(", "),
            }),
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
        waypoints: [{ x: position.x, y: position.y }],
      },
    ],
  };
}
