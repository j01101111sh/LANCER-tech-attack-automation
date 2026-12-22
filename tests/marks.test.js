import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { MODULE_ID } from "../scripts/settings.js";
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

const SHRIKE_CODE = { lid: "ms_neurospike", action: "Shrike Code" };

const namesOf = (token) => [...token.actor.effects].map((e) => e.name);
const find = (message, selector) => render(message).querySelector(selector);

beforeEach(() => {
  setupFoundry();
  initApplyStatusesHooks();
  initStatusExpiryHooks();
});

test("a hit marks the target with an effect that names the attacker", async () => {
  connectGM();
  const target = addTarget({ id: "target" });

  const message = await invade(target, SHRIKE_CODE);

  const [mark] = target.actor.effects;
  assert.equal(mark.name, "Shrike Code (attacker)");
  assert.match(mark.description, /2 heat/);
  assert.match(
    find(message, ".apply-statuses-btn").textContent,
    /Shrike Code Applied/,
  );
  assert.deepEqual(ui.notifications.list, []);
});

test("a miss doesn't mark the target", async () => {
  connectGM();
  const target = addTarget({ id: "target" });

  const message = await invade(target, { ...SHRIKE_CODE, hit: false });

  assert.deepEqual(namesOf(target), []);
  assert.equal(find(message, ".apply-statuses-btn"), null);
});

test("the button marks the target when no GM was online for the hit", async () => {
  const target = addTarget({ id: "target" });
  const message = await invade(target, SHRIKE_CODE);
  assert.deepEqual(namesOf(target), []);
  assert.match(ui.notifications.list[0].text, /^Shrike Code: A GM must be/);

  connectGM();
  await click(find(message, ".apply-statuses-btn"));

  assert.deepEqual(namesOf(target), ["Shrike Code (attacker)"]);
});

test("the same mark isn't added twice", async () => {
  connectGM();
  const target = addTarget({ id: "target" });

  await invade(target, SHRIKE_CODE);
  await invade(target, SHRIKE_CODE);

  assert.deepEqual(namesOf(target), ["Shrike Code (attacker)"]);
});

test("the GM can undo a mark and apply it again", async () => {
  game.user = connectGM();
  const target = addTarget({ id: "target" });
  const message = await invade(target, SHRIKE_CODE);

  await click(find(message, ".undo-statuses-btn"));
  assert.deepEqual(namesOf(target), []);

  await click(find(message, ".apply-statuses-btn"));
  assert.deepEqual(namesOf(target), ["Shrike Code (attacker)"]);
});

test("a mark ends at the end of the target's next turn", async () => {
  connectGM();
  const target = addTarget({ id: "target" });
  const combat = startCombat(target);
  await combat.activate(target);
  await invade(target, SHRIKE_CODE);
  await combat.nextTurn();
  assert.equal(namesOf(target).length, 1);

  await combat.activate(target);
  await combat.nextTurn();

  assert.deepEqual(namesOf(target), []);
});

test("marks don't depend on the setting for the Apply button", async () => {
  connectGM();
  game.settings.set(MODULE_ID, "applyStatuses", false);
  const target = addTarget({ id: "target" });

  await invade(target, SHRIKE_CODE);

  assert.equal(namesOf(target).length, 1);
});
