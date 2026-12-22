import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initDimensionalEmblemHooks } from "../scripts/actions/dimensional-emblems.js";
import { initSceneLimitHooks } from "../scripts/scene-limits.js";
import { initTokenMoveHooks } from "../scripts/token-moves.js";
import {
  addTarget,
  answerPlacement,
  click,
  clickSpace,
  connectGM,
  invade,
  moveToken,
  regionPlaces,
  render,
  settle,
  setupFoundry,
} from "./helpers/foundry.js";

const LID = "ms_h0r_os_system_upgrade_iii";
const find = (message, selector) => render(message).querySelector(selector);
const heatCards = () =>
  game.damageCards.filter(({ title }) => title.includes("Emblems"));

let attacker, target, walker;

const useEmblems = (options) =>
  invade(target, {
    lid: LID,
    action: "Dimensional Emblems",
    actor: attacker.actor,
    ...options,
  });

/** Uses the invade, and places constructs above, and to both sides below. */
async function placeEmblems() {
  const message = await useEmblems();
  await click(find(message, ".place-emblems-btn"));
  await clickSpace(5, 4);
  await clickSpace(4, 6);
  await clickSpace(6, 6);
  // The invade's own heat has the same title
  game.damageCards.length = 0;
  return message;
}

/** Moves a token while the GM's client is the one that reacts to it. */
async function moveAsGM(...args) {
  const { user } = game;
  game.user = connectGM();
  await moveToken(...args);
  game.user = user;
}

beforeEach(() => {
  setupFoundry();
  initDimensionalEmblemHooks();
  initSceneLimitHooks();
  initTokenMoveHooks();
  connectGM();
  attacker = addTarget({ id: "me", isOwner: true });
  target = addTarget({ id: "target", position: 5, row: 5 });
  walker = addTarget({ id: "walker", position: 1, row: 4 });
});

test("the attacker places three constructs", async () => {
  const message = await placeEmblems();

  assert.deepEqual(regionPlaces(), [[[5, 4]], [[4, 6]], [[6, 6]]]);
  assert.equal(find(message, ".place-emblems-btn"), null);
  assert.equal(
    render(message).querySelectorAll(".delete-emblem-btn").length,
    3,
  );
});

test("only valid spaces can be chosen", async () => {
  addTarget({ id: "wall", position: 6, row: 4 });
  const message = await useEmblems();
  await click(find(message, ".place-emblems-btn"));
  const assertRefused = async (x, y) => {
    const count = ui.notifications.list.length;
    await clickSpace(x, y);
    const shown = ui.notifications.list.slice(count);
    assert.ok(shown.some(({ text }) => /highlighted spaces/.test(text)));
  };

  await assertRefused(6, 4); // Occupied
  await assertRefused(5, 5); // The target's own
  await assertRefused(8, 5); // Not adjacent to the target
  await clickSpace(4, 4);
  await assertRefused(5, 4); // Adjacent to the first
  // Leaves no space for the third one
  await assertRefused(5, 6);
  await clickSpace(4, 6);
  await clickSpace(6, 6);

  assert.equal(regionPlaces().length, 3);
});

test("fewer are placed if there is no room for three", async () => {
  const free = ["4.4", "6.6"];
  for (const i of [4, 5, 6])
    for (const j of [4, 5, 6])
      if (!free.includes(`${i}.${j}`) && (i !== 5 || j !== 5))
        addTarget({ id: `wall${i}${j}`, position: j, row: i });
  const message = await useEmblems();

  await click(find(message, ".place-emblems-btn"));
  await clickSpace(4, 4);
  await clickSpace(6, 6);

  assert.deepEqual(regionPlaces(), [[[4, 4]], [[6, 6]]]);
});

test("Escape places nothing", async () => {
  const message = await useEmblems();
  await click(find(message, ".place-emblems-btn"));
  await clickSpace(4, 4);
  const { KeyboardEvent } = document.defaultView;
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  await settle();

  assert.deepEqual(regionPlaces(), []);
  assert.notEqual(find(message, ".place-emblems-btn"), null);
});

test("a character that walks through one takes 2 heat", async () => {
  await placeEmblems();

  await moveAsGM(walker, 4);
  assert.equal(heatCards().length, 0);
  await moveAsGM(walker, 9);

  assert.deepEqual(heatCards()[0].damage, [{ type: "Heat", val: "2" }]);
  assert.deepEqual(heatCards()[0].targetIds, ["walker"]);
  assert.deepEqual(regionPlaces(), [[[4, 6]], [[6, 6]]]);
});

test("passing through two at once adds up", async () => {
  await placeEmblems();
  walker.document.y = 600;

  await moveAsGM(walker, 9);

  assert.equal(heatCards().length, 1);
  assert.equal(heatCards()[0].damage[0].val, "4");
});

test("teleporting over one doesn't trigger it, but into it does", async () => {
  await placeEmblems();

  await moveAsGM(walker, 9, { action: "teleport" });
  assert.equal(heatCards().length, 0);
  await moveAsGM(walker, 5, { action: "teleport" });

  assert.equal(heatCards().length, 1);
});

test("being pulled through one counts, but undoing that doesn't", async () => {
  await placeEmblems();
  target = walker;
  Object.assign(walker.document, { x: 300, y: 400 });
  game.user = connectGM();
  answerPlacement("change", "move");
  const message = await invade(walker, {
    lid: "ms_h0r_os_system_upgrade_i",
    action: "Puppet System",
  });
  await click(find(message, ".token-move-btn"));
  await clickSpace(7, 4);
  assert.equal(heatCards().length, 1);

  // Put it back in the way of the undo
  target = addTarget({ id: "target2", position: 5, row: 5 });
  await placeEmblems();
  await click(find(message, ".undo-move-btn"));

  assert.equal(heatCards().length, 0);
  assert.equal(regionPlaces().length, 3);
});

test("objects and undone moves don't trigger them", async () => {
  await placeEmblems();
  const mine = addTarget({
    id: "mine",
    type: "deployable",
    position: 1,
    row: 4,
  });

  await moveAsGM(mine, 9);
  await moveAsGM(walker, 9, { method: "undo" });

  assert.equal(heatCards().length, 0);
  assert.equal(regionPlaces().length, 3);
});

test("using it again removes the attacker's earlier constructs", async () => {
  const first = await placeEmblems();
  target = addTarget({ id: "next", position: 12, row: 5 });

  const message = await useEmblems();
  await click(find(message, ".place-emblems-btn"));
  assert.equal(regionPlaces().length, 3);
  await clickSpace(12, 4);
  await clickSpace(11, 6);
  await clickSpace(13, 6);

  assert.deepEqual(regionPlaces(), [[[12, 4]], [[11, 6]], [[13, 6]]]);
  assert.match(render(first).textContent, /Construct 1 is gone/);
});

test("the attacker can delete a construct", async () => {
  const message = await placeEmblems();

  await click(find(message, ".delete-emblem-btn"));

  assert.deepEqual(regionPlaces(), [[[4, 6]], [[6, 6]]]);
  assert.match(render(message).textContent, /Construct 1 is gone/);
});

test("they disappear when the scene ends", async () => {
  await placeEmblems();
  game.user = connectGM();

  Hooks.callAll("deleteCombat", { started: true });
  await settle();

  assert.deepEqual(regionPlaces(), []);
});

test("a GM is needed to place them, and a hit", async () => {
  game.users.activeGM = null;
  await click(find(await useEmblems(), ".place-emblems-btn"));
  assert.match(ui.notifications.list[0].text, /A GM must be online/);

  const miss = await useEmblems({ hit: false });
  assert.equal(find(miss, ".place-emblems-btn"), null);
});
