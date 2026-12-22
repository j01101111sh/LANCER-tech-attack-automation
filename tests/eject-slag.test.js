import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initEjectSlagHooks } from "../scripts/actions/eject-slag.js";
import { initPromptHooks } from "../scripts/prompts.js";
import { initSaveHooks } from "../scripts/saves.js";
import { initSceneLimitHooks } from "../scripts/scene-limits.js";
import {
  addTarget,
  click,
  connectGM,
  invade,
  lastMessage,
  moveToken,
  regionPlaces,
  render,
  settle,
  setupFoundry,
  startCombat,
} from "./helpers/foundry.js";

const find = (message, selector) => render(message).querySelector(selector);
const hasArea = () => regionPlaces().length > 0;
const questions = () =>
  [...game.messages.values()].filter((message) =>
    message.getFlag("lancer-tech-attack-automation", "savers"),
  );
const burnCards = () =>
  game.damageCards.filter(({ damage }) => damage.length === 2);

let attacker, target, walker;

const ejectSlag = async (options) => {
  const message = await invade(target, {
    lid: "ms_immolate",
    action: "Eject Slag",
    actor: attacker.actor,
    ...options,
  });
  await settle();
  return message;
};

beforeEach(() => {
  setupFoundry();
  initPromptHooks();
  initSaveHooks();
  initSceneLimitHooks();
  initEjectSlagHooks();
  game.user = connectGM();
  attacker = addTarget({ id: "me", isOwner: true });
  attacker.actor.system.save = 13;
  target = addTarget({ id: "target", position: 8, row: 5 });
  walker = addTarget({
    id: "walker",
    isOwner: true,
    position: 1,
    row: 5,
  });
});

test("a hit draws a burst 2 without the target's space", async () => {
  await ejectSlag();

  const [spaces] = regionPlaces();
  assert.equal(spaces.length, 24);
  assert.ok(!spaces.some(([x, y]) => x === 8 && y === 5));
  assert.ok(spaces.some(([x, y]) => x === 6 && y === 3));
});

test("the area fits around large targets", async () => {
  target = addTarget({ id: "large", position: 12, row: 4, size: 2 });

  await ejectSlag();

  // 6 by 6 spaces, without the 4 of the target
  assert.equal(regionPlaces()[0].length, 32);
});

test("a miss draws nothing", async () => {
  await ejectSlag({ hit: false });

  assert.equal(hasArea(), false);
});

test("the GM can draw the area later, and remove it", async () => {
  const gm = game.user;
  game.users.activeGM = null;
  const message = await ejectSlag();
  assert.equal(hasArea(), false);

  game.users.activeGM = gm;
  await click(find(message, ".draw-slag-btn"));
  assert.equal(hasArea(), true);
  await click(find(message, ".remove-slag-btn"));

  assert.equal(hasArea(), false);
  assert.equal(find(message, ".draw-slag-btn"), null);
});

test("entering asks for an Engineering save once per round", async () => {
  const combat = startCombat(attacker, walker);
  await ejectSlag();

  await moveToken(walker, 6);
  assert.equal(questions().length, 1);
  assert.match(render(lastMessage()).textContent, /walker is in the slag/);
  assert.match(
    find(lastMessage(), ".roll-save-btn").textContent,
    /Engineering.*13\+/,
  );

  await moveToken(walker, 1);
  await moveToken(walker, 6);
  assert.equal(questions().length, 1);

  await moveToken(walker, 1);
  await combat.nextRound();
  await moveToken(walker, 6);
  assert.equal(questions().length, 2);
});

test("a failed save posts 2 heat and 1 burn, and a successful one doesn't", async () => {
  await ejectSlag();
  game.statRolls = [13, 12];

  await moveToken(walker, 6);
  await click(find(lastMessage(), ".roll-save-btn"));
  assert.equal(game.statCards[0].path, "system.eng");
  assert.equal(burnCards().length, 0);

  // Outside of combat, entering again counts
  await moveToken(walker, 1);
  await moveToken(walker, 6);
  await click(find(questions().at(-1), ".roll-save-btn"));

  assert.deepEqual(burnCards()[0].damage, [
    { type: "Heat", val: "2" },
    { type: "Burn", val: "1" },
  ]);
  assert.deepEqual(burnCards()[0].targetIds, ["walker"]);
});

test("starting a turn in the area asks for the save", async () => {
  const combat = startCombat(attacker, walker, target);
  walker.document.position = 7;
  await ejectSlag();
  assert.equal(questions().length, 0);

  await combat.activate(walker);
  assert.equal(questions().length, 1);
  await combat.nextTurn();

  // The target's own space isn't part of it
  await combat.activate(target);
  assert.equal(questions().length, 1);
});

test("it disappears at the end of the attacker's next turn", async () => {
  const combat = startCombat(attacker, walker);
  await combat.activate(attacker);
  await ejectSlag();

  await combat.nextTurn();
  assert.equal(hasArea(), true);
  await combat.activate(walker);
  await combat.nextTurn();
  await combat.nextRound();
  assert.equal(hasArea(), true);
  await combat.activate(attacker);
  assert.equal(hasArea(), true);
  await combat.nextTurn();

  assert.equal(hasArea(), false);
});

test("it disappears when the scene ends", async () => {
  await ejectSlag();

  Hooks.callAll("deleteCombat", { started: true });
  await settle();

  assert.equal(hasArea(), false);
});

test("objects and undone moves don't need saves", async () => {
  await ejectSlag();
  const mine = addTarget({ id: "mine", type: "deployable", row: 5 });

  await moveToken(mine, 6);
  await moveToken(walker, 6, { method: "undo" });

  assert.equal(questions().length, 0);
});

test("without the saves setting, the message has no button", async () => {
  await game.settings.set("lancer-tech-attack-automation", "rollSaves", false);
  await ejectSlag();

  await moveToken(walker, 6);

  assert.match(render(lastMessage()).textContent, /walker is in the slag/);
  assert.equal(find(lastMessage(), ".roll-save-btn"), null);
});
