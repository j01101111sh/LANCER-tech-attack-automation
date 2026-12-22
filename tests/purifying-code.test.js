import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initPurifyingCodeHooks } from "../scripts/actions/purifying-code.js";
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
  render,
  setupFoundry,
  startCombat,
} from "./helpers/foundry.js";

const LID = "ms_purifying_code";

const find = (message, selector) => render(message).querySelector(selector);
const getPrompts = () =>
  [...game.messages.values()].filter((m) => m.getFlag(MODULE_ID, "prompt"));
const namesOf = (token) => [...token.actor.effects].map((e) => e.name);

let target, combat;

/** Uses an option on the target, and lets it take its next turn. */
async function useAndEndTurn(action) {
  await invade(target, { lid: LID, action });
  game.damageCards = [];
  await combat.activate(target);
  assert.deepEqual(getPrompts(), []);
  await combat.nextTurn();
}

/** Which answer is suggested on the newest message. */
function getSuggestion() {
  const buttons = [...render(lastMessage()).querySelectorAll("button")];
  return buttons
    .filter((button) => button.textContent.includes("Suggested"))
    .map((button) => button.className.match(/prompt-(\w+)-btn/)[1]);
}

// Reset the callbacks of earlier tests by registering them only once
initPurifyingCodeHooks();

beforeEach(() => {
  setupFoundry();
  initPromptHooks();
  initApplyStatusesHooks();
  initStatusExpiryHooks();
  game.user = connectGM();
  target = addTarget({ id: "target" });
  combat = startCombat(target);
});

for (const [action, { alone, adjacent }] of Object.entries({
  FLAW_plus: { alone: "roll", adjacent: "skip" },
  FLAW_minus: { alone: "skip", adjacent: "roll" },
})) {
  test(`${action} asks the GM at the end of the target's next turn`, async () => {
    await useAndEndTurn(action);

    assert.deepEqual(namesOf(target), []);
    assert.equal(getPrompts().length, 1);
    assert.deepEqual(lastMessage()._source.whisper, ["gm"]);
    assert.match(render(lastMessage()).textContent, /No adjacent characters/);
    assert.deepEqual(getSuggestion(), [alone]);
    assert.deepEqual(game.damageCards, []);
  });

  test(`${action} suggests an answer when someone is adjacent`, async () => {
    addTarget({ id: "near", position: 1 });

    await useAndEndTurn(action);

    assert.match(render(lastMessage()).textContent, /characters: near\./);
    assert.deepEqual(getSuggestion(), [adjacent]);
  });
}

test("the damage is 1d6+2 AP explosive, dealt by the attacker", async () => {
  await useAndEndTurn("FLAW_plus");
  game.damageCards = [];

  await click(find(lastMessage(), ".prompt-roll-btn"));

  const [card] = game.damageCards;
  assert.equal(card.actorId, "attacker");
  assert.deepEqual(card.damage, [{ type: "Explosive", val: "1d6+2" }]);
  assert.equal(card.ap, true);
  assert.deepEqual(card.targetIds, ["target"]);
});

test("the GM can decide that there is no damage", async () => {
  await useAndEndTurn("FLAW_plus");
  const message = lastMessage();

  await click(find(message, ".prompt-skip-btn"));

  assert.deepEqual(game.damageCards, []);
  assert.equal(find(message, "button"), null);
});

test("either option replaces the other", async () => {
  await invade(target, { lid: LID, action: "FLAW_plus" });
  await invade(target, { lid: LID, action: "FLAW_minus" });
  assert.deepEqual(namesOf(target), ["FLAW_minus (attacker)"]);

  await invade(target, { lid: LID, action: "FLAW_plus" });
  assert.deepEqual(namesOf(target), ["FLAW_plus (attacker)"]);
});

test("nothing is suggested when the scene isn't shown", async () => {
  await invade(target, { lid: LID, action: "FLAW_plus" });
  addTarget({ id: "near", position: 1 });
  target.document.computeRange = () => {
    throw new Error("Tokens not drawn to canvas");
  };

  await combat.activate(target);
  await combat.nextTurn();

  assert.deepEqual(getSuggestion(), []);
  assert.match(render(lastMessage()).textContent, /couldn't be checked/);
});

test("it also ends when the setting for expiring statuses is off", async () => {
  game.settings.set(MODULE_ID, "expireStatuses", false);

  await useAndEndTurn("FLAW_plus");

  assert.deepEqual(namesOf(target), []);
  assert.equal(getPrompts().length, 1);
});
