import { localize } from "./i18n.js";
import { pickToken } from "./tokens.js";

/**
 * A place for a token on the grid, with the spaces it occupies there and how far it
 * is from what it was searched around.
 * @typedef {{x: number, y: number, spaces: object[], range: number}} Position
 */

const HIGHLIGHT_LAYER = "lancer-tech-attack-automation.placement";
const CANDIDATE_COLOR = "#8a8a8a";

/** The colors of suggested places, so several tokens can be told apart. */
const COLORS = [
  "#33bbff",
  "#ff9933",
  "#66dd66",
  "#ff66cc",
  "#ffee44",
  "#aa77ff",
  "#ff5555",
  "#44dddd",
];

const getKey = ({ i, j }) => `${i}.${j}`;

/** The grid spaces that a token occupies, now or at another position. */
export function getSpaces(token, { x, y } = token) {
  return token.getOccupiedGridSpaceOffsets({ x, y });
}

/** The distance between the closest of two groups of grid spaces. */
export function getRange(grid, spacesA, spacesB) {
  const ranges = spacesA.flatMap((a) =>
    spacesB.map((b) => grid.measurePath([a, b]).spaces),
  );
  return Math.min(...ranges);
}

/** Lists the grid spaces up to some distance from others, which are included. */
export function listSpaces(grid, around, radius) {
  const found = new Map(around.map((space) => [getKey(space), space]));
  let edge = around;
  for (let distance = 0; distance < radius; distance += 1) {
    const next = [];
    for (const space of edge.flatMap((s) => grid.getAdjacentOffsets(s))) {
      if (found.has(getKey(space))) continue;
      found.set(getKey(space), space);
      next.push(space);
    }
    edge = next;
  }
  return [...found.values()];
}

/** Whether two groups of grid spaces have any in common. */
export function overlaps(spacesA, spacesB) {
  const keys = new Set(spacesA.map(getKey));
  return spacesB.some((space) => keys.has(getKey(space)));
}

/**
 * Finds the tokens that occupy any of some spaces. Hidden tokens are left out, because
 * the user may not know about them.
 * @param {Scene} scene
 * @param {object[]} spaces
 * @param {TokenDocument[]} [ignored] - Tokens that don't count.
 */
export function findTokensIn(scene, spaces, ignored = []) {
  return scene.tokens.filter(
    (token) =>
      !token.hidden &&
      !ignored.includes(token) &&
      overlaps(spaces, getSpaces(token)),
  );
}

/** Whether all of some spaces are on the scene, and not in the padding around it. */
export function isOnScene(scene, spaces) {
  const { x, y, width, height } = scene.dimensions.sceneRect;
  return spaces.every((space) => {
    const center = scene.grid.getCenterPoint(space);
    return (
      center.x > x &&
      center.x < x + width &&
      center.y > y &&
      center.y < y + height
    );
  });
}

/**
 * Lists the positions of a token that moves along a path of grid spaces. It moves as a
 * whole, so each step is as far as the one from the path's first space.
 * @param {TokenDocument} token
 * @param {object[]} path - Starts at the token's current position, which is left out.
 */
export function followPath(token, [start, ...path]) {
  const { grid } = token.parent;
  const origin = grid.getTopLeftPoint(start);
  return path.map((space) => {
    const point = grid.getTopLeftPoint(space);
    const { x, y } = token.getSnappedPosition({
      x: token.x + point.x - origin.x,
      y: token.y + point.y - origin.y,
    });
    return { x, y, spaces: getSpaces(token, { x, y }) };
  });
}

/**
 * Lists every step of a token that is pulled or pushed to a position in a straight
 * line, so Foundry knows which spaces it passes through.
 */
export function listSteps(token, position) {
  const { grid } = token.parent;
  const path = grid.getDirectPath([
    getSpaces(token)[0],
    getSpaces(token, position)[0],
  ]);
  // The last step is exact, even if the token wasn't aligned to the grid before
  return [...followPath(token, path).slice(0, -1), position].map(
    ({ x, y }) => ({ x, y }),
  );
}

/**
 * Lists the positions where a token would be on the scene, not on another token, and
 * close enough to some spaces.
 * @param {TokenDocument} token
 * @param {object[]} around - The spaces to search around.
 * @param {number} maxRange - How far away the token's closest space can be.
 * @param {TokenDocument[]} [ignored] - Tokens that can be in the way.
 * @returns {Position[]} Closest first.
 */
export function listFreePositions(token, around, maxRange, ignored = []) {
  const scene = token.parent;
  const { grid } = scene;
  // A large token's first space can be farther away than its closest one
  const reach = maxRange + Math.ceil(Math.max(token.width, token.height));
  const positions = new Map();
  for (const space of listSpaces(grid, around, reach)) {
    const { x, y } = token.getSnappedPosition(grid.getTopLeftPoint(space));
    const id = `${x}.${y}`;
    if (positions.has(id)) continue;
    const spaces = getSpaces(token, { x, y });
    positions.set(id, { x, y, spaces, range: getRange(grid, spaces, around) });
  }
  return [...positions.values()]
    .filter(
      ({ spaces, range }) =>
        range <= maxRange &&
        isOnScene(scene, spaces) &&
        findTokensIn(scene, spaces, [token, ...ignored]).length === 0,
    )
    .sort((a, b) => a.range - b.range);
}

/** Finds the position closest to a point, measured in a straight line. */
export function findClosest(positions, { x, y }) {
  const getDistance = (p) => Math.hypot(p.x - x, p.y - y);
  return positions.reduce(
    (best, p) => (best && getDistance(best) <= getDistance(p) ? best : p),
    null,
  );
}

/** Shows positions on the canvas, only for this user. */
function highlight(grid, groups) {
  const layer = canvas.interface.grid;
  layer.addHighlightLayer(HIGHLIGHT_LAYER);
  layer.clearHighlightLayer(HIGHLIGHT_LAYER);
  for (const { positions, color, alpha } of groups)
    for (const space of positions.flatMap(({ spaces }) => spaces)) {
      const { x, y } = grid.getTopLeftPoint(space);
      const options = { x, y, color: parseInt(color.slice(1), 16), alpha };
      layer.highlightPosition(HIGHLIGHT_LAYER, options);
    }
}

function clearHighlight() {
  canvas.interface.grid.destroyHighlightLayer(HIGHLIGHT_LAYER);
}

/**
 * Waits for the user to click one of some positions on the canvas.
 * @returns {Promise<Position|null>} Null if the user presses Escape.
 */
function clickPosition(grid, positions) {
  ui.notifications.info(localize("placement.click"));
  return new Promise((resolve) => {
    const finish = (position) => {
      document.removeEventListener("pointerdown", onClick, { capture: true });
      document.removeEventListener("keydown", onKey, { capture: true });
      resolve(position);
    };
    // These run before Foundry's own handlers, so the click selects nothing else
    const onClick = (event) => {
      if (event.button !== 0 || event.target.id !== "board") return;
      event.preventDefault();
      event.stopPropagation();
      const point = canvas.canvasCoordinatesFromClient({
        x: event.clientX,
        y: event.clientY,
      });
      const clicked = [grid.getOffset(point)];
      const matches = positions.filter(({ spaces }) =>
        overlaps(spaces, clicked),
      );
      // Large tokens can cover a space in several ways. Center it on the click.
      const position = matches.reduce((best, match) => {
        const getDistance = ({ spaces }) => {
          const centers = spaces.map((space) => grid.getCenterPoint(space));
          const average = (axis) =>
            centers.reduce((sum, c) => sum + c[axis], 0) / centers.length;
          return Math.hypot(average("x") - point.x, average("y") - point.y);
        };
        return best && getDistance(best) <= getDistance(match) ? best : match;
      }, null);
      if (position) finish(position);
      else ui.notifications.warn(localize("placement.notHighlighted"));
    };
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      finish(null);
    };
    document.addEventListener("pointerdown", onClick, { capture: true });
    document.addEventListener("keydown", onKey, { capture: true });
  });
}

/**
 * Lets the user click one of some grid spaces.
 * @param {object} grid
 * @param {object[]} spaces
 * @param {object[]} [chosen] - Spaces to show as chosen before.
 * @returns {Promise<object|null>} Null if the user presses Escape.
 */
export async function chooseSpace(grid, spaces, chosen = []) {
  const positions = spaces.map((space) => ({ spaces: [space] }));
  try {
    highlight(grid, [
      { positions, color: COLORS[0], alpha: 0.5 },
      { positions: [{ spaces: chosen }], color: COLORS[1], alpha: 0.7 },
    ]);
    const position = await clickPosition(grid, positions);
    return position && position.spaces[0];
  } finally {
    clearHighlight();
  }
}

function createContent(entries, texts) {
  const content = document.createElement("div");
  for (const text of texts) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    content.append(paragraph);
  }
  const list = document.createElement("ul");
  list.style.listStyle = "none";
  entries.forEach(({ token, positions, position, describe }, index) => {
    const item = document.createElement("li");
    const swatch = document.createElement("i");
    swatch.className = position ? "fas fa-square" : "far fa-square";
    swatch.style.color = COLORS[index % COLORS.length];
    const { name } = token;
    const key = positions.length > 0 ? "placement.choose" : "placement.noPlace";
    const text = position
      ? (describe?.(position) ?? name)
      : localize(key, { name });
    item.append(swatch, ` ${text}`);
    list.append(item);
  });
  content.append(list);
  return content;
}

/**
 * Shows where tokens would end up, and lets the user change that before confirming.
 * @param {object[]} entries - Each `token` with the `positions` it can go to, and the
 * suggested `position`, or null if the user has to choose. `describe` can return the
 * text for a position. It is the token's name if left out.
 * @param {object} options
 * @param {string} options.title - The title of the window.
 * @param {string[]} options.texts - The texts above the list of tokens.
 * @returns {Promise<{token: TokenDocument, position: Position}[]|null>} Null if the
 * user cancels.
 */
export async function confirmPlacement(entries, { title, texts }) {
  const current = entries.map((entry) => ({ ...entry }));
  const { grid } = current[0].token.parent;
  const getOptions = (entry) => {
    const taken = current
      .filter((other) => other !== entry && other.position)
      .flatMap(({ position }) => position.spaces);
    return entry.positions.filter(({ spaces }) => !overlaps(spaces, taken));
  };
  const getSuggestions = () =>
    current
      .map(({ position }, index) => ({
        positions: position ? [position] : [],
        color: COLORS[index % COLORS.length],
        alpha: 0.6,
      }))
      .filter(({ positions }) => positions.length > 0);
  const getCandidates = (entry) => ({
    positions: getOptions(entry),
    color: CANDIDATE_COLOR,
    alpha: 0.4,
  });

  try {
    for (;;) {
      const undecided = current.filter(({ position }) => !position);
      highlight(grid, [...getSuggestions(), ...undecided.map(getCandidates)]);
      const isComplete = undecided.length === 0;
      const action = await foundry.applications.api.DialogV2.wait({
        window: { title },
        content: createContent(current, texts),
        buttons: [
          ...(isComplete
            ? [
                {
                  action: "move",
                  label: localize("placement.move"),
                  icon: "fas fa-check",
                  default: true,
                },
              ]
            : []),
          {
            action: "change",
            label: localize(
              isComplete ? "placement.change" : "placement.chooseSpace",
            ),
            icon: "fas fa-crosshairs",
          },
          {
            action: "cancel",
            label: localize("placement.cancel"),
            icon: "fas fa-xmark",
          },
        ],
        rejectClose: false,
      });
      if (action === "move")
        return current.map(({ token, position }) => ({ token, position }));
      if (action !== "change") return null;

      const token =
        current.length === 1
          ? current[0].token
          : await pickToken(
              current.map((entry) => entry.token),
              {
                title,
                hint: localize("placement.whichToken"),
                ok: {
                  label: localize("placement.change"),
                  icon: "fas fa-crosshairs",
                },
              },
            );
      if (!token) continue;
      const entry = current.find((other) => other.token === token);
      const candidates = getCandidates(entry);
      highlight(grid, [...getSuggestions(), candidates]);
      entry.position =
        (await clickPosition(grid, candidates.positions)) ?? entry.position;
    }
  } finally {
    clearHighlight();
  }
}
