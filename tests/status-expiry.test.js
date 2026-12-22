import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { MODULE_ID } from "../scripts/settings.js";
import { initStatusExpiryHooks } from "../scripts/status-expiry.js";
import {
  addActor,
  addTarget,
  connectGM,
  setupFoundry,
  startCombat,
  techAttack,
} from "./helpers/foundry.js";

const CHOMOLUNGMA = { name: "Chomolungma", system: { lid: "mf_chomolungma" } };

/** Hits a token with an invade and clicks its Apply button. */
async function applyInvade(target, attack = {}) {
  const message = await techAttack({
    actor: addActor(),
    ...attack,
    data: {
      invade: true,
      hit_results: [{ target, hit: true }],
      ...attack.data,
    },
  });
  const html = document.createElement("li");
  html.innerHTML = '<div class="message-content"></div>';
  Hooks.callAll("renderChatMessageHTML", message, html, {});
  html.querySelector(".apply-statuses-btn").click();
  await new Promise((resolve) => setImmediate(resolve));
}

const applyLockout = (target) =>
  applyInvade(target, {
    item: CHOMOLUNGMA,
    data: { action: { name: "Balance Control Lockout" }, effect: "Effect" },
  });

const statusesOf = (token) => [...token.actor.statuses].sort();

let target, other, combat;

beforeEach(() => {
  setupFoundry();
  initApplyStatusesHooks();
  initStatusExpiryHooks();
  connectGM();
  target = addTarget({ id: "target" });
  other = addTarget({ id: "other" });
  combat = startCombat(other, target);
});

test("statuses last until the end of the target's next turn", async () => {
  await combat.activate(other);
  await applyInvade(target);
  await combat.nextTurn();
  await combat.nextRound();
  assert.deepEqual(statusesOf(target), ["impaired", "slow"]);

  await combat.activate(target);
  assert.deepEqual(statusesOf(target), ["impaired", "slow"]);

  await combat.nextTurn();
  assert.deepEqual(statusesOf(target), []);
  assert.deepEqual(ui.notifications.list, []);
});

test("statuses applied during the target's turn last until the end of the following one", async () => {
  await combat.activate(target);
  await applyInvade(target);
  await combat.nextTurn();
  assert.deepEqual(statusesOf(target), ["impaired", "slow"]);

  await combat.activate(target);
  await combat.nextTurn();
  assert.deepEqual(statusesOf(target), []);
});

test("activating someone else or starting a round also ends the turn", async () => {
  await applyInvade(target);
  await combat.activate(target);
  await combat.activate(other);
  assert.deepEqual(statusesOf(target), []);

  await applyInvade(target);
  await combat.activate(target);
  await combat.nextRound();
  assert.deepEqual(statusesOf(target), []);
});

test("going back a turn doesn't end it", async () => {
  await applyInvade(target);
  await combat.activate(target);
  await combat.previousTurn();
  assert.deepEqual(statusesOf(target), ["impaired", "slow"]);

  await combat.activate(target);
  await combat.nextTurn();
  assert.deepEqual(statusesOf(target), []);
});

test("statuses from another source are left alone", async () => {
  const dazed = addTarget({ id: "dazed", statuses: ["slow", "jammed"] });
  combat = startCombat(dazed);
  await applyInvade(dazed);

  await combat.activate(dazed);
  await combat.nextTurn();

  assert.deepEqual(statusesOf(dazed), ["jammed", "slow"]);
});

test("a second invade during the target's turn extends the statuses", async () => {
  await applyInvade(target);
  await combat.activate(target);
  await applyInvade(target);
  await combat.nextTurn();
  assert.deepEqual(statusesOf(target), ["impaired", "slow"]);

  await combat.activate(target);
  await combat.nextTurn();
  assert.deepEqual(statusesOf(target), []);
});

test("Immobilized expires but Prone doesn't", async () => {
  await applyLockout(target);
  await applyLockout(target);
  assert.deepEqual(statusesOf(target), ["immobilized", "prone"]);

  await combat.activate(target);
  await combat.nextTurn();

  assert.deepEqual(statusesOf(target), ["prone"]);
});

test("one status that can't be removed doesn't stop the others", async () => {
  await applyInvade(target);
  const [effect] = target.actor.effects;
  effect.delete = async () => {
    throw new Error("broken");
  };

  await combat.activate(target);
  await combat.nextTurn();

  assert.deepEqual(statusesOf(target), [effect.status]);
  assert.match(ui.notifications.list[0].text, /Couldn't expire/);
});

test("nothing expires when the setting is off", async () => {
  game.settings.set(MODULE_ID, "expireStatuses", false);
  await applyInvade(target);

  await combat.activate(target);
  await combat.nextTurn();

  assert.deepEqual(statusesOf(target), ["impaired", "slow"]);
});
