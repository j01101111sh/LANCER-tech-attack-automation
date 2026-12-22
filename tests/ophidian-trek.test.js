import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initTokenMoveHooks } from "../scripts/token-moves.js";
import {
  addTarget,
  answerPlacement,
  click,
  clickSpace,
  connectGM,
  invade,
  placeOf,
  render,
  setupFoundry,
} from "./helpers/foundry.js";

const getButton = (message) => render(message).querySelector(".token-move-btn");

let attacker, target;

const trek = () =>
  invade(target, {
    lid: "ms_metafold_carver",
    action: "Ophidian Trek",
    actor: attacker.actor,
  });

beforeEach(() => {
  setupFoundry();
  initTokenMoveHooks();
  connectGM();
  attacker = addTarget({ id: "me", isOwner: true, row: 2 });
  target = addTarget({ id: "target", position: 9, row: 2 });
  answerPlacement("move");
  game.rollTotals = [4];
});

test("the target is teleported the rolled distance toward the attacker", async () => {
  const message = await trek();

  await click(getButton(message));

  assert.equal(
    [...game.messages.values()].filter((m) => m.content === "1d6+1: 4").length,
    1,
  );
  assert.deepEqual(placeOf(target), [5, 2]);
  assert.equal(getButton(message).disabled, true);
});

test("it stops next to an attacker that is closer than the roll", async () => {
  game.rollTotals = [7];
  target.document.position = 4;

  await click(getButton(await trek()));

  assert.deepEqual(placeOf(target), [1, 2]);
});

test("large targets move as a whole and don't end on the attacker", async () => {
  game.rollTotals = [7];
  target = addTarget({ id: "large", position: 5, row: 4, size: 3 });

  await click(getButton(await trek()));

  const [x, y] = placeOf(target);
  assert.ok(x > 0 || y > 2, `${x}, ${y}`);
  assert.ok(x < 5);
});

test("canceling keeps the roll for the next click", async () => {
  answerPlacement("cancel", "move");
  const message = await trek();
  await click(getButton(message));
  assert.deepEqual(placeOf(target), [9, 2]);

  await click(getButton(message));

  assert.deepEqual(placeOf(target), [5, 2]);
});

test("the user is told that it fails if a token is in the way", async () => {
  addTarget({ id: "wall", position: 5, row: 2 });
  answerPlacement("cancel");

  await click(getButton(await trek()));

  const [{ text, actions }] = game.placementWindows;
  assert.match(text, /teleport fails .*isn't free: wall/);
  assert.deepEqual(actions, ["change", "cancel"]);
  assert.deepEqual(placeOf(target), [9, 2]);
});

test("tokens in between don't matter", async () => {
  addTarget({ id: "between", position: 7, row: 2 });

  await click(getButton(await trek()));

  assert.deepEqual(placeOf(target), [5, 2]);
});

test("only spaces at the same distance can be chosen instead", async () => {
  answerPlacement("change", "move");

  await click(getButton(await trek()));
  await clickSpace(6, 2);
  assert.match(ui.notifications.list.at(-1).text, /one of the highlighted/);
  await clickSpace(5, 3);

  assert.deepEqual(placeOf(target), [5, 3]);
});

test("a target next to the attacker stays", async () => {
  target.document.position = 1;

  await click(getButton(await trek()));

  assert.match(ui.notifications.list[0].text, /already as close/);
});
