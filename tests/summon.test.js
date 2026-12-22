import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initTokenMoveHooks } from "../scripts/token-moves.js";
import {
  addTarget,
  answerPlacement,
  click,
  connectGM,
  invade,
  placeOf,
  render,
  setupFoundry,
} from "./helpers/foundry.js";

const getButton = (message) => render(message).querySelector(".token-move-btn");

let attacker, target, listed;

const summon = (on = target) =>
  invade(on, { lid: "ms_beckoner", action: "Summon", actor: attacker.actor });

/** Answers the list of characters. Everyone who starts selected stays selected. */
function pickPreselected() {
  foundry.applications.api.DialogV2.input = async ({ content }) => {
    const inputs = [...content.querySelectorAll("input")];
    listed = inputs.map(({ name }) => name);
    return Object.fromEntries(
      inputs.map((input) => [input.name, input.hasAttribute("checked")]),
    );
  };
}

const areAdjacent = (a, b) => a.document.computeRange(b.document) === 1;

beforeEach(() => {
  setupFoundry();
  initTokenMoveHooks();
  connectGM();
  pickPreselected();
  answerPlacement("move");
  attacker = addTarget({ id: "me", isOwner: true, position: 0, row: 5 });
  target = addTarget({ id: "target", position: 6, row: 5 });
});

test("characters within range 3 are pulled next to the target", async () => {
  const near = addTarget({ id: "near", position: 9, row: 5 });
  const far = addTarget({ id: "far", position: 10, row: 5 });

  await click(getButton(await summon()));

  assert.deepEqual(listed, ["near"]);
  assert.deepEqual(placeOf(near), [7, 5]);
  assert.deepEqual(placeOf(far), [10, 5]);
  assert.deepEqual(placeOf(target), [6, 5]);
});

test("the attacker and allies are pulled too, but not objects", async () => {
  attacker.document.position = 3;
  addTarget({ id: "mine", position: 8, row: 5, type: "deployable" });

  await click(getButton(await summon()));

  assert.deepEqual(listed, ["me"]);
  assert.deepEqual(placeOf(attacker), [5, 5]);
});

test("everyone gets a space of their own", async () => {
  const tokens = [3, 4, 5, 6].map((row) =>
    addTarget({ id: `t${row}`, position: 9, row }),
  );

  await click(getButton(await summon()));

  const places = new Set(tokens.map((token) => `${placeOf(token)}`));
  assert.equal(places.size, 4);
  for (const token of tokens) assert.ok(areAdjacent(token, target));
});

test("adjacent characters stay where they are", async () => {
  const adjacent = addTarget({ id: "adjacent", position: 7, row: 5 });
  const near = addTarget({ id: "near", position: 9, row: 5 });

  await click(getButton(await summon()));

  assert.deepEqual(placeOf(adjacent), [7, 5]);
  assert.ok(areAdjacent(near, target));
});

test("characters go as close as possible when there is no room", async () => {
  // Everything next to the target is full, except for objects that aren't pulled
  for (const [x, y] of [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j])))
    if (x || y)
      addTarget({
        id: `mine${x}${y}`,
        type: "deployable",
        position: 6 + x,
        row: 5 + y,
      });
  const near = addTarget({ id: "near", position: 9, row: 5 });

  await click(getButton(await summon()));

  assert.deepEqual(placeOf(near), [8, 5]);
});

test("it works around large targets", async () => {
  const large = addTarget({ id: "large", position: 12, row: 4, size: 3 });
  const near = addTarget({ id: "near", position: 17, row: 5 });

  await click(getButton(await summon(large)));

  assert.deepEqual(placeOf(near), [15, 5]);
});

test("the pull passes through every space and isn't voluntary", async () => {
  addTarget({ id: "near", position: 9, row: 5 });
  const moves = [];
  Hooks.on("moveToken", (token, { passed }, options) =>
    moves.push({ waypoints: passed.waypoints, options }),
  );

  await click(getButton(await summon()));

  const [{ waypoints, options }] = moves;
  assert.deepEqual(
    waypoints.map(({ x, action }) => [x, action]),
    [
      [800, "forced"],
      [700, "forced"],
    ],
  );
  assert.equal(options["lancer-tech-attack-automation"].involuntary, true);
});

test("nobody moves without a confirmation", async () => {
  const near = addTarget({ id: "near", position: 9, row: 5 });
  answerPlacement("cancel");

  await click(getButton(await summon()));

  assert.deepEqual(placeOf(near), [9, 5]);
});

test("the user is told when nobody is near", async () => {
  await click(getButton(await summon()));

  assert.match(ui.notifications.list[0].text, /no other characters/);
});
