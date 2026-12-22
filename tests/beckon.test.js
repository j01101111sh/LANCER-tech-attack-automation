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

const find = (message, selector) => render(message).querySelector(selector);
const getButton = (message) => find(message, ".token-move-btn");
const energyCards = () =>
  game.damageCards.filter(({ damage }) => damage[0].type === "Energy");

let attacker, target;

const beckon = (on = target) =>
  invade(on, { lid: "ms_beckoner", action: "Beckon", actor: attacker.actor });

beforeEach(() => {
  setupFoundry();
  initTokenMoveHooks();
  connectGM();
  attacker = addTarget({ id: "me", type: "mech", isOwner: true, position: 2 });
  target = addTarget({ id: "target", position: 6, row: 3, elevation: 2 });
  answerPlacement("move");
});

test("the tokens swap places and elevations after a confirmation", async () => {
  const message = await beckon();
  assert.deepEqual(energyCards(), []);

  await click(getButton(message));

  assert.match(game.placementWindows[0].text, /1d6\+2 AP energy damage/);
  assert.deepEqual(placeOf(attacker), [6, 3]);
  assert.deepEqual(placeOf(target), [2, 0]);
  assert.equal(attacker.document.elevation, 2);
  assert.equal(target.document.elevation, 0);
  assert.deepEqual(energyCards()[0].damage, [{ type: "Energy", val: "1d6+2" }]);
  assert.deepEqual(energyCards()[0].targetIds, ["me"]);
  assert.equal(energyCards()[0].ap, true);
  assert.equal(getButton(message).disabled, true);
  assert.equal(find(message, ".undo-move-btn"), null);
});

test("canceling moves nobody and rolls nothing", async () => {
  answerPlacement("cancel");
  const message = await beckon();

  await click(getButton(message));

  assert.deepEqual(placeOf(attacker), [2, 0]);
  assert.deepEqual(energyCards(), []);
  assert.equal(getButton(message).disabled, false);
});

test("the GM can undo the swap", async () => {
  game.user = connectGM();
  const message = await beckon();
  await click(getButton(message));

  await click(find(message, ".undo-move-btn"));

  assert.deepEqual(placeOf(attacker), [2, 0]);
  assert.deepEqual(placeOf(target), [6, 3]);
  assert.equal(target.document.elevation, 2);
  assert.equal(getButton(message).disabled, false);
});

test("a larger target is moved to where it fits", async () => {
  target = addTarget({ id: "large", position: 6, row: 5, size: 2 });
  addTarget({ id: "wall", position: 3, row: 1 });

  await click(getButton(await beckon()));

  assert.deepEqual(placeOf(attacker), [6, 5]);
  // It would be on the other token if it had the same corner as the attacker
  assert.deepEqual(placeOf(target), [1, 0]);
});

test("the user can choose another space on the scene", async () => {
  answerPlacement("change", "move");
  foundry.applications.api.DialogV2.input = async () => ({ token: "target" });

  await click(getButton(await beckon()));
  // This one is too far away
  await clickSpace(8, 0);
  assert.match(ui.notifications.list.at(-1).text, /one of the highlighted/);
  await clickSpace(3, 1);

  assert.deepEqual(placeOf(target), [3, 1]);
  assert.deepEqual(placeOf(attacker), [6, 3]);
});

test("Escape goes back without changing the space", async () => {
  answerPlacement("change", "move");
  foundry.applications.api.DialogV2.input = async () => ({ token: "target" });

  await click(getButton(await beckon()));
  const { KeyboardEvent } = document.defaultView;
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(placeOf(target), [2, 0]);
});

for (const [description, options, reason] of [
  ["isn't a mech", { type: "pilot" }, /isn't a mech/],
  ["is smaller", { actorSize: 0.5 }, /is smaller/],
]) {
  test(`the user is told that it fails if the target ${description}`, async () => {
    const other = addTarget({ id: "other", position: 9, ...options });

    await click(getButton(await beckon(other)));

    assert.match(ui.notifications.list[0].text, reason);
    assert.deepEqual(energyCards(), []);
    assert.deepEqual(game.placementWindows, []);
  });
}

test("nothing is rolled when there is no GM to move the target", async () => {
  game.users.activeGM = null;

  await click(getButton(await beckon()));

  assert.match(ui.notifications.list[0].text, /^Beckon: A GM must be online/);
  assert.deepEqual(energyCards(), []);
});

test("a miss has no button", async () => {
  const message = await invade(target, {
    lid: "ms_beckoner",
    action: "Beckon",
    actor: attacker.actor,
    hit: false,
  });

  assert.equal(getButton(message), null);
});
