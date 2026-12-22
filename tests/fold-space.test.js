import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initFoldSpaceHooks } from "../scripts/actions/fold-space.js";
import { initPromptHooks } from "../scripts/prompts.js";
import { initSceneLimitHooks } from "../scripts/scene-limits.js";
import {
  addTarget,
  click,
  connectGM,
  invade,
  lastMessage,
  render,
  settle,
  setupFoundry,
  startCombat,
} from "./helpers/foundry.js";

const find = (message, selector) => render(message).querySelector(selector);
const getButton = (message) => find(message, ".fold-space-btn");

let target, other;

const fold = (options) =>
  invade(target, {
    lid: "ms_metafold_carver",
    action: "Fold Space",
    ...options,
  });

beforeEach(() => {
  setupFoundry();
  initPromptHooks();
  initSceneLimitHooks();
  initFoldSpaceHooks();
  connectGM();
  target = addTarget({ id: "target", position: 3 });
  other = addTarget({ id: "other", position: 8 });
});

test("the target is hidden until its next turn starts", async () => {
  const combat = startCombat(target, other);
  const message = await fold();
  assert.equal(target.document.hidden, false);

  await click(getButton(message));
  assert.equal(target.document.hidden, true);
  assert.equal(getButton(message).disabled, true);
  assert.equal(find(message, ".bring-back-btn"), null);

  await combat.activate(other);
  await combat.nextTurn();
  assert.equal(target.document.hidden, true);
  const count = game.messages.size;
  await combat.activate(target);
  assert.equal(target.document.hidden, false);
  assert.match(getButton(message).textContent, /Target Returned/);
  assert.equal(game.messages.size, count);
});

test("a target that is hit on its own turn waits for the next one", async () => {
  const combat = startCombat(target, other);
  await combat.activate(target);
  await click(getButton(await fold()));

  await combat.nextTurn();
  assert.equal(target.document.hidden, true);
  await combat.nextRound();
  await combat.activate(target);

  assert.equal(target.document.hidden, false);
});

test("the player is asked to move if the space was taken", async () => {
  const combat = startCombat(target, other);
  await click(getButton(await fold()));
  other.document.position = 3;

  await combat.activate(target);

  assert.match(
    render(lastMessage()).textContent,
    /target has returned, but its space isn't free: other/,
  );
});

test("the GM can bring it back early, and hide it again", async () => {
  game.user = connectGM();
  const message = await fold();
  await click(getButton(message));

  await click(find(message, ".bring-back-btn"));

  assert.equal(target.document.hidden, false);
  assert.equal(getButton(message).disabled, false);
});

test("it returns when the scene ends", async () => {
  game.user = connectGM();
  await click(getButton(await fold()));

  Hooks.callAll("deleteCombat", { started: true });
  await settle();

  assert.equal(target.document.hidden, false);
});

test("tokens that the GM hid aren't revealed", async () => {
  const combat = startCombat(target, other);
  target.document.hidden = true;

  await click(getButton(await fold()));
  assert.match(ui.notifications.list[0].text, /already hidden/);
  await combat.activate(target);

  assert.equal(target.document.hidden, true);
});

test("players need a GM to hide the target", async () => {
  game.users.activeGM = null;

  await click(getButton(await fold()));

  assert.match(ui.notifications.list[0].text, /A GM must be online/);
});

test("a miss has no button", async () => {
  assert.equal(getButton(await fold({ hit: false })), null);
});
