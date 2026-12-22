import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { MODULE_ID } from "../scripts/settings.js";
import {
  addActor,
  addTarget,
  setupFoundry,
  techAttack,
} from "./helpers/foundry.js";

/** Makes an invade with a hit or miss for each target ID. */
function invade(results, { item, ...data } = {}) {
  const hit_results = Object.entries(results).map(([id, hit]) => ({
    target: addTarget({ id }),
    hit,
    crit: false,
  }));
  return techAttack({
    actor: addActor(),
    item,
    data: { invade: true, hit_results, ...data },
  });
}

beforeEach(() => setupFoundry());

test("an invade that hits rolls 2 heat once, without the damage window", async () => {
  await invade({ enemy: true });

  assert.equal(game.damageWindows, 0);
  assert.equal(game.damageCards.length, 1);
  const [{ message, ...card }] = game.damageCards;
  assert.deepEqual(card, {
    actorId: "attacker",
    title: "attacker DAMAGE",
    damage: [{ type: "Heat", val: "2" }],
    targetIds: ["enemy"],
  });
});

test("the heat card is named after the item", async () => {
  await invade({ enemy: true }, { item: { name: "Hacker", system: {} } });

  assert.equal(game.damageCards[0].title, "Hacker DAMAGE");
});

test("only targets that were hit are offered the heat", async () => {
  await invade({ "hit-1": true, missed: false, "hit-2": true });

  assert.equal(game.damageCards.length, 1);
  assert.deepEqual(game.damageCards[0].targetIds, ["hit-1", "hit-2"]);
});

for (const [description, results, data] of [
  ["an invade that misses", { enemy: false }],
  ["an invade without targets", {}],
  ["a tech attack that isn't an invade", { enemy: true }, { invade: false }],
]) {
  test(`${description} doesn't roll heat`, async () => {
    await invade(results, data);

    assert.deepEqual(game.damageCards, []);
  });
}

test("no heat is rolled when the setting is off", async () => {
  game.settings.set(MODULE_ID, "invadeHeat", false);

  await invade({ enemy: true });

  assert.deepEqual(game.damageCards, []);
});

test("an error in the heat roll doesn't fail the attack", async () => {
  const message = await invade({ enemy: true }, { hit_results: null });

  assert.ok(message.content.includes("TECH ATTACK"));
  assert.deepEqual(game.damageCards, []);
});
