import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { initSaveHooks } from "../scripts/saves.js";
import { MODULE_ID } from "../scripts/settings.js";
import { initStatusExpiryHooks } from "../scripts/status-expiry.js";
import {
  DISPOSITIONS,
  addActor,
  addTarget,
  click,
  connectGM,
  render,
  setupFoundry,
  startCombat,
  techAttack,
} from "./helpers/foundry.js";

function invade(target, name, lid, hit = true) {
  return techAttack({
    actor: addActor({ save: 12 }),
    item: { name, system: { lid } },
    data: {
      invade: true,
      action: { name },
      effect: "Effect",
      hit_results: [{ target, hit }],
    },
  });
}

const smite = (target, hit) => invade(target, "Smite", "ms_smite", hit);
const logicBomb = (target) =>
  invade(target, "Logic Bomb", "ms_viral_logic_suite");

const find = (message, selector) => render(message).querySelector(selector);
const getRows = (message) =>
  [...render(message).querySelectorAll(".save-row")].map(
    (row) => row.firstChild.textContent,
  );
const statusesOf = (token) => [...token.actor.statuses].sort();

/** Rolls the first save that is still open. */
async function rollSave(message, total) {
  game.statRolls = [total];
  await click(find(message, ".roll-save-btn"));
}

/** The tokens listed in the window, with whether they were preselected. */
let listed;

function answerWindow(changes = {}) {
  foundry.applications.api.DialogV2.input = async ({ content }) => {
    const inputs = [...content.querySelectorAll("input")];
    listed = Object.fromEntries(
      inputs.map((i) => [i.name, i.hasAttribute("checked")]),
    );
    return { ...listed, ...changes };
  };
}

beforeEach(() => {
  setupFoundry();
  initSaveHooks();
  initApplyStatusesHooks();
  initStatusExpiryHooks();
  answerWindow();
  listed = null;
});

test("a save uses Lancer's Systems roll and succeeds at the save target", async () => {
  const target = addTarget({ id: "target", isOwner: true });
  const message = await smite(target);
  assert.deepEqual(getRows(message), ["target: Has to save"]);
  assert.match(find(message, ".roll-save-btn").textContent, /Systems.*12\+/);

  await rollSave(message, 12);

  assert.equal(game.statCards[0].path, "system.sys");
  assert.deepEqual(getRows(message), ["target: Saved"]);
  assert.equal(find(message, ".roll-save-btn"), null);
  assert.equal(find(message, ".apply-statuses-btn"), null);
});

test("a failed save offers the status, which the GM can undo", async () => {
  game.user = connectGM();
  const target = addTarget({ id: "target", isOwner: true });
  const message = await smite(target);
  assert.equal(find(message, ".apply-statuses-btn"), null);

  await rollSave(message, 11);
  assert.deepEqual(getRows(message), ["target: Failed"]);

  await click(find(message, ".apply-statuses-btn"));
  assert.deepEqual(statusesOf(target), ["stunned"]);
  assert.equal(find(message, ".apply-statuses-btn").disabled, true);

  await click(find(message, ".undo-statuses-btn"));
  assert.deepEqual(statusesOf(target), []);
  assert.equal(find(message, ".apply-statuses-btn").disabled, false);
});

test("closing the roll window leaves the save open", async () => {
  const message = await smite(addTarget({ id: "target", isOwner: true }));

  await rollSave(message, null);

  assert.deepEqual(getRows(message), ["target: Has to save"]);
  assert.equal(find(message, ".roll-save-btn").disabled, false);
});

test("only the owner of a character gets the button for its save", async () => {
  const target = addTarget({ id: "target" });
  const message = await smite(target);

  assert.deepEqual(getRows(message), ["target: Has to save"]);
  assert.equal(find(message, ".roll-save-btn"), null);
});

test("a player's save against someone else's attack is saved by the GM", async () => {
  const target = addTarget({ id: "target", isOwner: true });
  const message = await smite(target);
  game.user = { id: "defender", isGM: false, targets: new Set() };

  await rollSave(message, 5);
  assert.match(ui.notifications.list[0].text, /A GM must be online/);
  assert.equal(game.statCards.length, 0);

  connectGM();
  await rollSave(message, 5);
  assert.deepEqual(getRows(message), ["target: Failed"]);
});

test("a save can't be rolled twice, even from another copy of the card", async () => {
  const message = await smite(addTarget({ id: "target", isOwner: true }));
  const otherCopy = find(message, ".roll-save-btn");
  await rollSave(message, 5);

  game.statRolls = [20];
  await click(otherCopy);

  assert.deepEqual(getRows(message), ["target: Failed"]);
  assert.match(ui.notifications.list[0].text, /already rolled/);
});

test("the GM's client only accepts results for characters that have to save", async () => {
  const message = await smite(addTarget({ id: "target" }));
  const query = CONFIG.queries[`${MODULE_ID}.recordSave`];

  await query({ messageId: message.id, id: "other", succeeded: false });

  assert.equal(message.getFlag(MODULE_ID, "saveResults"), undefined);
});

test("names are shown as text", async () => {
  const target = addTarget({ id: "target" });
  target.document.name = "<img src=x>";

  assert.deepEqual(getRows(await smite(target)), ["<img src=x>: Has to save"]);
});

test("Logic Bomb lists the burst, with the target and hostile characters preselected", async () => {
  const target = addTarget({ id: "target", position: 5 });
  addTarget({ id: "enemy", position: 7 });
  addTarget({
    id: "ally",
    position: 6,
    disposition: DISPOSITIONS.FRIENDLY,
  });
  addTarget({ id: "mine", position: 4, type: "deployable" });
  addTarget({ id: "far", position: 8 });
  const message = await logicBomb(target);
  assert.deepEqual(getRows(message), []);

  await click(find(message, ".choose-savers-btn"));

  assert.deepEqual(listed, {
    target: true,
    mine: false,
    ally: false,
    enemy: true,
  });
  assert.deepEqual(getRows(message), [
    "target: Has to save",
    "enemy: Has to save",
  ]);
});

test("Logic Bomb's list can change until someone rolls", async () => {
  const target = addTarget({ id: "target", isOwner: true });
  addTarget({ id: "enemy", position: 1 });
  const message = await logicBomb(target);
  const button = find(message, ".choose-savers-btn");
  await click(button);

  answerWindow({ enemy: false });
  await click(find(message, ".choose-savers-btn"));
  assert.deepEqual(getRows(message), ["target: Has to save"]);

  await rollSave(message, 5);
  assert.equal(find(message, ".choose-savers-btn"), null);
  answerWindow();
  await click(button);
  assert.deepEqual(getRows(message), ["target: Failed"]);
});

test("the Apply button can be used again when more characters fail", async () => {
  game.user = connectGM();
  const target = addTarget({ id: "target", isOwner: true });
  const slowed = addTarget({
    id: "slowed",
    position: 1,
    isOwner: true,
    statuses: ["slow"],
  });
  const lucky = addTarget({ id: "lucky", position: 2, isOwner: true });
  const message = await logicBomb(target);
  await click(find(message, ".choose-savers-btn"));

  await rollSave(message, 5);
  await click(find(message, ".apply-statuses-btn"));
  assert.deepEqual(statusesOf(target), ["slow"]);

  await rollSave(message, 5);
  await click(find(message, ".apply-statuses-btn"));
  assert.equal(find(message, ".apply-statuses-btn").disabled, true);

  await rollSave(message, 20);
  assert.equal(find(message, ".apply-statuses-btn").disabled, true);

  await click(find(message, ".undo-statuses-btn"));
  assert.deepEqual(statusesOf(target), []);
  assert.deepEqual(statusesOf(slowed), ["slow"]);
  assert.deepEqual(statusesOf(lucky), []);
});

test("a miss asks for no saves", async () => {
  const message = await smite(addTarget({ id: "target" }), false);

  assert.equal(find(message, ".saves-container"), null);
});

test("nothing is offered when the saves setting is off", async () => {
  game.settings.set(MODULE_ID, "rollSaves", false);
  const target = addTarget({ id: "target", isOwner: true });

  for (const message of [await smite(target), await logicBomb(target)])
    assert.equal(find(message, "button"), null);
});

/** Slows a token with Logic Bomb. */
async function slow(token) {
  game.user.targets = new Set([token]);
  answerWindow({ other: false });
  const message = await logicBomb(token);
  await click(find(message, ".choose-savers-btn"));
  await rollSave(message, 5);
  await click(find(message, ".apply-statuses-btn"));
}

async function takeTurn(combat, token) {
  await combat.activate(token);
  await combat.nextTurn();
}

test("Logic Bomb's Slowed ends after a turn away from other characters", async () => {
  game.user = connectGM();
  const target = addTarget({ id: "target", isOwner: true });
  const other = addTarget({ id: "other", position: 1 });
  const combat = startCombat(target, other);
  await slow(target);

  await takeTurn(combat, target);
  await takeTurn(combat, target);
  assert.deepEqual(statusesOf(target), ["slow"]);

  other.document.position = 2;
  await takeTurn(combat, other);
  assert.deepEqual(statusesOf(target), ["slow"]);

  await takeTurn(combat, target);
  assert.deepEqual(statusesOf(target), []);
});

for (const [description, options] of [
  ["hidden tokens", { hidden: true }],
  ["defeated characters", { statuses: ["downandout"] }],
  ["deployables", { type: "deployable" }],
]) {
  test(`${description} don't keep Logic Bomb's Slowed`, async () => {
    game.user = connectGM();
    const target = addTarget({ id: "target", isOwner: true });
    addTarget({ id: "other", position: 1, ...options });
    const combat = startCombat(target);
    await slow(target);

    await takeTurn(combat, target);

    assert.deepEqual(statusesOf(target), []);
  });
}

test("Logic Bomb and Fragment Signal together Slow for the longer of the two", async () => {
  game.user = connectGM();
  const target = addTarget({ id: "target", isOwner: true });
  const other = addTarget({ id: "other", position: 1 });
  const combat = startCombat(target);
  const fragmentSignal = async () => {
    const message = await techAttack({
      actor: addActor(),
      data: { invade: true, hit_results: [{ target, hit: true }] },
    });
    await click(find(message, ".apply-statuses-btn"));
  };

  await fragmentSignal();
  await slow(target);
  await takeTurn(combat, target);
  assert.deepEqual(statusesOf(target), ["slow"]);

  other.document.position = 5;
  await combat.activate(target);
  await fragmentSignal();
  await combat.nextTurn();
  assert.deepEqual(statusesOf(target), ["impaired", "slow"]);

  await takeTurn(combat, target);
  assert.deepEqual(statusesOf(target), []);
});

test("the GM is told when adjacency can't be measured", async () => {
  game.user = connectGM();
  const target = addTarget({ id: "target", isOwner: true });
  addTarget({ id: "other", position: 5 });
  const combat = startCombat(target);
  await slow(target);
  target.document.computeRange = () => {
    throw new Error("Tokens not drawn to canvas");
  };

  await takeTurn(combat, target);

  assert.deepEqual(statusesOf(target), ["slow"]);
  assert.match(ui.notifications.list.at(-1).text, /Remove it by hand/);
});
