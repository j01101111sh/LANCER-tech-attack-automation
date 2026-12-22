import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initMovementDamageHooks } from "../scripts/actions/movement-damage.js";
import { createMark } from "../scripts/marks.js";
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

const find = (message, selector) => render(message).querySelector(selector);
const getButton = (message) => find(message, ".token-move-btn");

let target;

const puppet = () =>
  invade(target, {
    lid: "ms_h0r_os_system_upgrade_i",
    action: "Puppet System",
  });

beforeEach(() => {
  setupFoundry();
  initTokenMoveHooks();
  connectGM();
  target = addTarget({ id: "target", position: 8, row: 5, speed: 4 });
  answerPlacement("change", "move");
});

test("the attacker chooses where the target moves within its Speed", async () => {
  const message = await puppet();

  await click(getButton(message));
  assert.match(game.placementWindows[0].text, /has Speed 4/);
  assert.deepEqual(game.placementWindows[0].actions, ["change", "cancel"]);
  await clickSpace(13, 5);
  assert.match(ui.notifications.list.at(-1).text, /one of the highlighted/);
  await clickSpace(11, 5);

  assert.match(game.placementWindows[1].text, /target: 3 of 4 spaces/);
  assert.deepEqual(placeOf(target), [11, 5]);
  assert.equal(getButton(message).disabled, true);
});

test("the target doesn't move before the confirmation", async () => {
  answerPlacement("change", "cancel");

  await click(getButton(await puppet()));
  await clickSpace(11, 5);

  assert.deepEqual(placeOf(target), [8, 5]);
});

test("the GM can undo the move", async () => {
  game.user = connectGM();
  const message = await puppet();
  await click(getButton(message));
  await clickSpace(11, 5);

  await click(find(message, ".undo-move-btn"));

  assert.deepEqual(placeOf(target), [8, 5]);
});

test("large targets are measured by how far they move", async () => {
  target = addTarget({ id: "large", position: 12, row: 4, size: 3, speed: 2 });

  await click(getButton(await puppet()));
  // Its closest space to the start would only be 2 spaces away
  await clickSpace(17, 5);
  assert.match(ui.notifications.list.at(-1).text, /one of the highlighted/);
  await clickSpace(16, 5);

  const [x] = placeOf(target);
  assert.equal(x, 14);
});

test("the move doesn't count as voluntary for Banish", async () => {
  initMovementDamageHooks();
  game.user = connectGM();
  const message = await puppet();
  await createMark(target.actor, "banish", message);
  const count = game.messages.size;

  await click(getButton(message));
  await clickSpace(11, 5);

  assert.deepEqual(placeOf(target), [11, 5]);
  assert.equal(game.messages.size, count);
});

test("a target without Speed can't be moved", async () => {
  target = addTarget({ id: "slow", position: 3, row: 1, speed: 0 });

  await click(getButton(await puppet()));

  assert.match(ui.notifications.list[0].text, /has no Speed/);
});
