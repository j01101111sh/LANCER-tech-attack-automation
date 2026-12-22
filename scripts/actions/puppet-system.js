import { localize } from "../i18n.js";
import {
  confirmPlacement,
  getRange,
  getSpaces,
  listFreePositions,
  listSteps,
} from "../placement.js";

/** Plans the move of Puppet System. See `TOKEN_MOVES` in `scripts/token-moves.js`. */
export async function planPuppetSystem(message, [target]) {
  const { name, actor } = target;
  const speed = actor.system.speed ?? 0;
  if (speed <= 0)
    return { warnings: [{ key: "puppetSystem.noSpeed", data: { name } }] };

  // A large token moves as far as each of its spaces does
  const { grid } = target.parent;
  const [start, ...rest] = getSpaces(target);
  const getDistance = ({ spaces }) => getRange(grid, [start], [spaces[0]]);
  const positions = listFreePositions(target, [start, ...rest], speed).filter(
    (position) => {
      const distance = getDistance(position);
      return distance > 0 && distance <= speed;
    },
  );
  const placed = await confirmPlacement(
    [
      {
        token: target,
        positions,
        position: null,
        describe: (position) =>
          localize("puppetSystem.distance", {
            name,
            distance: getDistance(position),
            speed,
          }),
      },
    ],
    {
      title: localize("settings.puppetSystem.name"),
      texts: [localize("puppetSystem.hint", { name, speed })],
    },
  );
  if (!placed) return {};
  return {
    moves: [
      {
        uuid: target.uuid,
        action: "forced",
        waypoints: listSteps(target, placed[0].position),
      },
    ],
  };
}
