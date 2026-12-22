import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { initEndCheckHooks } from "../scripts/end-checks.js";
import { initSaveHooks } from "../scripts/saves.js";
import { MODULE_ID } from "../scripts/settings.js";
import {
  addTarget,
  click,
  connectGM,
  invade,
  render,
  rollFromSheet,
  setupFoundry,
} from "./helpers/foundry.js";

const DISABLE = { lid: "t_hacker", action: "Disable Life Support" };

let target, message;

/** Rolls the target's save against Smite. */
async function rollSmiteSave() {
  const smite = await invade(target, { lid: "ms_smite", action: "Smite" });
  await click(render(smite).querySelector(".roll-save-btn"));
}

beforeEach(async () => {
  setupFoundry();
  initSaveHooks();
  initApplyStatusesHooks();
  initEndCheckHooks();
  connectGM();
  target = addTarget({ id: "target", isOwner: true });
  message = await invade(target, DISABLE);
  game.statRolls = [5];
});

test("saves that the module rolls get +1 Difficulty", async () => {
  await rollSmiteSave();

  assert.equal(game.statCards[0].difficulty, 1);
  assert.deepEqual(ui.notifications.list, []);
});

test("the check that ends it doesn't get the Difficulty", async () => {
  await click(render(message).querySelector(".end-check-btn"));

  assert.equal(game.statCards[0].difficulty, 0);
  assert.deepEqual(ui.notifications.list, []);
});

test("other stat rolls get a reminder", async () => {
  await rollFromSheet(target.actor, "system.hull");

  assert.equal(game.statCards[0].difficulty, 0);
  assert.match(ui.notifications.list[0].text, /target has \+1 Difficulty/);
});

test("nothing is added or shown when the setting is off", async () => {
  game.settings.set(MODULE_ID, "disableLifeSupport", false);
  game.statRolls = [5, 5];

  await rollSmiteSave();
  await rollFromSheet(target.actor, "system.hull");

  assert.deepEqual(
    game.statCards.map(({ difficulty }) => difficulty),
    [0, 0],
  );
  assert.deepEqual(ui.notifications.list, []);
});
