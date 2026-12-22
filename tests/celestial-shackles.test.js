import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { initEndCheckHooks } from "../scripts/end-checks.js";
import { initMarkHooks } from "../scripts/marks.js";
import { initSceneLimitHooks } from "../scripts/scene-limits.js";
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
  settle,
  setupFoundry,
} from "./helpers/foundry.js";

const find = (message, selector) => render(message).querySelector(selector);
const getTeleport = (message) => find(message, ".token-move-btn");
const isMarked = () => target.actor.effects.size > 0;

let attacker, target;

const shackle = (options) =>
  invade(target, {
    lid: "ms_h0r_os_system_upgrade_iii",
    action: "Celestial Shackles",
    actor: attacker.actor,
    ...options,
  });

beforeEach(() => {
  setupFoundry();
  initApplyStatusesHooks();
  initEndCheckHooks();
  initMarkHooks();
  initSceneLimitHooks();
  initTokenMoveHooks();
  connectGM();
  attacker = addTarget({ id: "me", isOwner: true });
  attacker.actor.system.save = 13;
  target = addTarget({ id: "target", position: 5, row: 5, elevation: 1 });
  answerPlacement("move");
});

test("the attacker can teleport the target back once", async () => {
  const message = await shackle();
  assert.equal(isMarked(), true);
  Object.assign(target.document, { x: 900, y: 200, elevation: 3 });

  await click(getTeleport(message));

  assert.deepEqual(placeOf(target), [5, 5]);
  assert.equal(target.document.elevation, 1);
  assert.equal(isMarked(), false);
  assert.equal(getTeleport(message).disabled, true);
});

test("nothing happens while the target is still there", async () => {
  const message = await shackle();

  await click(getTeleport(message));

  assert.match(ui.notifications.list[0].text, /hasn't left/);
  assert.equal(isMarked(), true);
});

test("canceling keeps the effect", async () => {
  answerPlacement("cancel");
  const message = await shackle();
  target.document.position = 9;

  await click(getTeleport(message));

  assert.deepEqual(placeOf(target), [9, 5]);
  assert.equal(isMarked(), true);
});

test("the closest free space is suggested if the marked one is taken", async () => {
  const message = await shackle();
  target.document.position = 9;
  const wall = addTarget({ id: "wall", position: 5, row: 5 });

  await click(getTeleport(message));

  assert.match(game.placementWindows[0].text, /isn't free/);
  assert.equal(target.document.computeRange(wall.document), 1);
});

test("the attacker chooses the space of a large target", async () => {
  target = addTarget({ id: "large", position: 5, row: 1, size: 2 });
  const message = await shackle();
  assert.equal(isMarked(), false);
  const button = find(message, ".apply-statuses-btn");
  assert.match(button.textContent, /Choose Space to Mark/);

  await click(button);
  await clickSpace(8, 1);
  assert.equal(isMarked(), false);
  await clickSpace(6, 2);
  assert.equal(isMarked(), true);

  // It still occupies the marked space after moving by one
  Object.assign(target.document, { x: 600, y: 200 });
  await click(getTeleport(message));
  assert.match(ui.notifications.list.at(-1).text, /hasn't left/);

  Object.assign(target.document, { x: 1200, y: 600 });
  await click(getTeleport(message));
  assert.deepEqual(placeOf(target), [5, 1]);
});

test("the target can end it with a save against the attacker", async () => {
  target = addTarget({ id: "own", isOwner: true, position: 8 });
  const message = await shackle();
  const button = find(message, ".end-check-btn");
  assert.match(button.textContent, /Quick Action: Roll Systems Save \(13\+\)/);

  game.statRolls = [12, 13];
  await click(button);
  assert.equal(isMarked(), true);
  await click(find(message, ".end-check-btn"));

  assert.equal(isMarked(), false);
  assert.equal(getTeleport(message), null);
});

test("it ends with the scene", async () => {
  game.user = connectGM();
  await shackle();

  Hooks.callAll("deleteCombat", { started: true });
  await settle();

  assert.equal(isMarked(), false);
});

test("a miss marks nothing", async () => {
  const message = await shackle({ hit: false });

  assert.equal(isMarked(), false);
  assert.equal(getTeleport(message), null);
});
