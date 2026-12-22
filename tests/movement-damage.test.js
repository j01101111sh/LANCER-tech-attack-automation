import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initMovementDamageHooks } from "../scripts/actions/movement-damage.js";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { initPromptHooks } from "../scripts/prompts.js";
import { MODULE_ID } from "../scripts/settings.js";
import { initStatusExpiryHooks } from "../scripts/status-expiry.js";
import {
  addTarget,
  click,
  connectGM,
  invade,
  lastMessage,
  moveToken,
  render,
  setupFoundry,
  startCombat,
} from "./helpers/foundry.js";

const BANISH = { lid: "ms_viral_logic_suite", action: "Banish" };
const MOLTEN_PUNCTURE = { lid: "ms_immolate", action: "Molten Puncture" };

const find = (message, selector) => render(message).querySelector(selector);
const getPrompts = () =>
  [...game.messages.values()].filter((m) => m.getFlag(MODULE_ID, "prompt"));

let target;

/** Moves the target and rolls the damage that is offered for it. */
async function moveAndRoll(position) {
  await moveToken(target, position);
  await click(find(lastMessage(), ".prompt-roll-btn"));
}

beforeEach(async () => {
  setupFoundry();
  initPromptHooks();
  initApplyStatusesHooks();
  initStatusExpiryHooks();
  initMovementDamageHooks();
  connectGM();
  target = addTarget({ id: "target", isOwner: true });
});

for (const [invadeData, type] of [
  [BANISH, "Heat"],
  [MOLTEN_PUNCTURE, "Burn"],
]) {
  test(`${invadeData.action} offers 2 ${type} for each space`, async () => {
    await invade(target, invadeData);
    game.damageCards = [];

    await moveToken(target, 2);
    const [prompt] = getPrompts();
    assert.match(render(prompt).textContent, /target moved 2 space/);
    assert.deepEqual(game.damageCards, []);

    await click(find(prompt, ".prompt-roll-btn"));
    assert.deepEqual(game.damageCards[0].damage, [{ type, val: "4" }]);
    assert.deepEqual(game.damageCards[0].targetIds, ["target"]);
    assert.equal(find(prompt, "button"), null);
    assert.match(find(prompt, ".prompt-answer").textContent, /rolled/);
  });
}

test("the maximum counts across several moves", async () => {
  await invade(target, BANISH);
  game.damageCards = [];

  await moveAndRoll(2);
  await moveAndRoll(4);
  await moveToken(target, 5);

  assert.deepEqual(
    game.damageCards.map(({ damage }) => damage[0].val),
    ["4", "2"],
  );
  assert.equal(getPrompts().length, 2);
});

test("a character with both marks is asked about each", async () => {
  await invade(target, BANISH);
  await invade(target, MOLTEN_PUNCTURE);
  game.damageCards = [];

  await moveToken(target, 3);
  for (const prompt of getPrompts())
    await click(find(prompt, ".prompt-roll-btn"));

  assert.deepEqual(
    game.damageCards.map(({ damage }) => damage[0]),
    [
      { type: "Heat", val: "6" },
      { type: "Burn", val: "6" },
    ],
  );
});

test("skipped moves don't count for the maximum", async () => {
  await invade(target, BANISH);
  game.damageCards = [];

  await moveToken(target, 3);
  await click(find(lastMessage(), ".prompt-skip-btn"));
  assert.deepEqual(game.damageCards, []);

  await moveAndRoll(6);
  assert.equal(game.damageCards[0].damage[0].val, "6");
});

test("two open questions can't deal more than the maximum", async () => {
  await invade(target, BANISH);
  game.damageCards = [];
  await moveToken(target, 2);
  await moveToken(target, 4);
  const [first, second] = getPrompts();

  await click(find(second, ".prompt-roll-btn"));
  assert.match(find(first, ".prompt-roll-btn").textContent, /Roll 2 Heat/);
  await click(find(first, ".prompt-roll-btn"));

  assert.deepEqual(
    game.damageCards.map(({ damage }) => damage[0].val),
    ["4", "2"],
  );
});

test("a teleport counts as one space", async () => {
  await invade(target, BANISH);

  await moveToken(target, 5, { action: "blink" });

  assert.match(find(lastMessage(), ".prompt-roll-btn").textContent, /Roll 2/);
});

for (const [description, options] of [
  ["undoing a move", { method: "undo" }],
  ["a forced move", { action: "forced" }],
  ["a move by another user", { user: { id: "someone" } }],
]) {
  test(`${description} offers nothing`, async () => {
    await invade(target, BANISH);

    await moveToken(target, 3, options);

    assert.deepEqual(getPrompts(), []);
  });
}

test("only owners of the character can answer", async () => {
  await invade(target, BANISH);
  await moveToken(target, 1);

  target.actor.isOwner = false;

  assert.equal(find(lastMessage(), "button"), null);
});

test("nothing is offered after the end of the target's next turn", async () => {
  const combat = startCombat(target);
  await invade(target, BANISH);
  await combat.activate(target);
  await combat.nextTurn();

  await moveToken(target, 3);

  assert.deepEqual(getPrompts(), []);
});

test("nothing is offered when the setting is off", async () => {
  await invade(target, BANISH);
  game.settings.set(MODULE_ID, "banish", false);

  await moveToken(target, 3);

  assert.deepEqual(getPrompts(), []);
});
