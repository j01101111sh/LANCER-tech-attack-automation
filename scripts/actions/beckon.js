import { localize } from "../i18n.js";
import {
  confirmPlacement,
  findClosest,
  getSpaces,
  listFreePositions,
  overlaps,
} from "../placement.js";
import { rollSelfDamage } from "../self-damage.js";
import { getActiveToken } from "../tokens.js";

/** How far from the other's place tokens of different Sizes can end up, in spaces. */
const ADJUSTMENT_RANGE = 2;

const SELF_DAMAGE = "1d6+2";

/** Finds out why Beckon fails on a target, if it does. */
function findProblem(attacker, target) {
  const { name, actor } = target;
  // NPCs can be something else than mechs, but Lancer doesn't say which are
  if (!["mech", "npc"].includes(actor.type))
    return { key: "beckon.notMech", data: { name } };
  if (actor.system.size < attacker.actor.system.size)
    return { key: "beckon.tooSmall", data: { name } };
  return null;
}

/**
 * Plans the swap of Beckon, and rolls the damage to the attacker once it is confirmed.
 * See `TOKEN_MOVES` in `scripts/token-moves.js`.
 */
export async function planBeckon(message, [target]) {
  const actor = game.actors.get(message.speaker.actor);
  const attacker = getActiveToken(actor)?.document;
  if (!attacker) return { warnings: [{ key: "tokenMoves.noAttacker" }] };
  const problem = findProblem(attacker, target);
  if (problem) return { warnings: [problem] };

  // Tokens of the same Size just swap. Otherwise the larger one is placed first,
  // because it has fewer options.
  const both = [attacker, target];
  const createEntry = (token, other, taken = []) => {
    const positions = listFreePositions(
      token,
      getSpaces(other),
      ADJUSTMENT_RANGE,
      both,
    );
    const free = positions.filter(({ spaces }) => !overlaps(spaces, taken));
    return { token, positions, position: findClosest(free, other) };
  };
  const targetEntry = createEntry(target, attacker);
  const attackerEntry = createEntry(
    attacker,
    target,
    targetEntry.position?.spaces,
  );
  const placed = await confirmPlacement([attackerEntry, targetEntry], {
    title: localize("settings.beckon.name"),
    texts: [localize("beckon.hint", { damage: SELF_DAMAGE })],
  });
  if (!placed) return {};

  await rollSelfDamage(actor, "beckon", SELF_DAMAGE);
  return {
    moves: placed.map(({ token, position: { x, y } }) => ({
      uuid: token.uuid,
      action: "teleport",
      waypoints: [
        { x, y, elevation: (token === target ? attacker : target).elevation },
      ],
    })),
  };
}
