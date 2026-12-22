import { localize } from "../i18n.js";
import {
  confirmPlacement,
  findClosest,
  getSpaces,
  listFreePositions,
  listSteps,
  overlaps,
} from "../placement.js";
import { findNearbyTokens, isCharacter, pickTokens } from "../tokens.js";

/** How far from the target characters are pulled, in spaces. */
const PULL_RANGE = 3;

/**
 * Suggests a place for each pulled token, as close to the target as possible. The
 * closest ones go first, so those that are already adjacent stay.
 */
function suggestPlaces(target, pulled) {
  const around = getSpaces(target);
  const tokens = pulled.map(({ token }) => token.document);
  const taken = [];
  return pulled.map(({ token: { document: token }, range }) => {
    // Nobody ends up farther away than before
    const positions = listFreePositions(
      token,
      around,
      Math.max(1, range),
      tokens,
    );
    const free = positions.filter(({ spaces }) => !overlaps(spaces, taken));
    const closest = free.filter((p) => p.range === free[0].range);
    const position = findClosest(closest, token);
    if (position) taken.push(...position.spaces);
    return { token, positions, position };
  });
}

/** Plans the pull of Summon. See `TOKEN_MOVES` in `scripts/token-moves.js`. */
export async function planSummon(message, [target]) {
  const nearby = findNearbyTokens([target], PULL_RANGE).filter(
    ({ token, isTarget }) => !isTarget && isCharacter(token.actor),
  );
  if (nearby.length === 0) return { warnings: [{ key: "summon.nobodyNear" }] };

  const title = localize("settings.summon.name");
  const picked = await pickTokens(nearby, {
    title,
    hint: localize("summon.pickHint"),
    ok: { label: localize("summon.next"), icon: "fas fa-arrow-right" },
    isPreselected: () => true,
  });
  if (!picked?.length) return {};

  const placed = await confirmPlacement(
    suggestPlaces(
      target,
      nearby.filter(({ token }) => picked.includes(token)),
    ),
    { title, texts: [localize("summon.hint", { name: target.name })] },
  );
  if (!placed) return {};
  return {
    moves: placed
      .filter(
        ({ token, position }) =>
          token.x !== position.x || token.y !== position.y,
      )
      .map(({ token, position }) => ({
        uuid: token.uuid,
        action: "forced",
        waypoints: listSteps(token, position),
      })),
  };
}
