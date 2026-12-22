import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { initEndCheckHooks } from "../scripts/end-checks.js";
import { initStatusExpiryHooks } from "../scripts/status-expiry.js";
import {
  addTarget,
  click,
  connectGM,
  invade,
  render,
  setupFoundry,
  startCombat,
} from "./helpers/foundry.js";

const INVADES = {
  "Disable Life Support": {
    stat: "sys",
    label: /Quick Action: Roll Systems.*10\+/,
  },
  "Hack./Slash": { stat: "sys", label: /Quick Action: Roll Systems.*10\+/ },
  "Jam Cockpit": { stat: "eng", label: /Full Action: Roll Engineering.*10\+/ },
};

const find = (message, selector) => render(message).querySelector(selector);
const getRow = (message) =>
  find(message, ".end-check-row").firstChild.textContent;
const isMarked = () => target.actor.effects.size > 0;

let target;

const hack = (action) => invade(target, { lid: "t_hacker", action });

async function rollCheck(message, total) {
  game.statRolls = [total];
  await click(find(message, ".end-check-btn"));
}

beforeEach(() => {
  setupFoundry();
  initApplyStatusesHooks();
  initEndCheckHooks();
  initStatusExpiryHooks();
  connectGM();
  target = addTarget({ id: "target", isOwner: true });
});

for (const [action, { stat, label }] of Object.entries(INVADES)) {
  test(`a successful check ends ${action}`, async () => {
    const message = await hack(action);
    assert.equal(getRow(message), "target: Still affected");
    assert.match(find(message, ".end-check-btn").textContent, label);

    await rollCheck(message, 10);

    assert.equal(game.statCards[0].path, `system.${stat}`);
    assert.equal(isMarked(), false);
    assert.equal(getRow(message), "target: No longer affected");
    assert.equal(find(message, ".end-check-btn"), null);
  });

  test(`a failed or canceled check doesn't end ${action}`, async () => {
    const message = await hack(action);

    await rollCheck(message, 9);
    await rollCheck(message, null);

    assert.equal(isMarked(), true);
    assert.notEqual(find(message, ".end-check-btn"), null);
  });

  test(`${action} has no turn limit`, async () => {
    const combat = startCombat(target);
    await hack(action);

    await combat.activate(target);
    await combat.nextTurn();

    assert.equal(isMarked(), true);
  });
}

test("removing the effect by hand refreshes the card", async () => {
  const message = await hack("Jam Cockpit");
  document.body.innerHTML = `<li data-message-id="${message.id}"></li>`;

  await [...target.actor.effects][0].delete();

  assert.deepEqual(ui.chat.updated, [message.id]);
  assert.equal(getRow(message), "target: No longer affected");
});

test("an outdated button says that the effect has ended", async () => {
  const button = find(await hack("Jam Cockpit"), ".end-check-btn");
  await [...target.actor.effects][0].delete();

  await click(button);

  assert.deepEqual(game.statCards, []);
  assert.match(ui.notifications.list[0].text, /has already ended/);
});

test("only the target's owner gets the button", async () => {
  target.actor.isOwner = false;
  const message = await hack("Jam Cockpit");

  assert.equal(getRow(message), "target: Still affected");
  assert.equal(find(message, ".end-check-btn"), null);
});
