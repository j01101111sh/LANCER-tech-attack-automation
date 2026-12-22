import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { MODULE_ID } from "../scripts/settings.js";
import {
  addTarget,
  basicAttack,
  connectGM,
  invade,
  setupFoundry,
  techAttack,
  weaponAttack,
} from "./helpers/foundry.js";

let target;

beforeEach(async () => {
  setupFoundry();
  initApplyStatusesHooks();
  connectGM();
  target = addTarget({ id: "target" });
  await invade(target, { lid: "ms_neurospike", action: "Shrike Code" });
  // Leave out the heat and the roll of the invade itself
  game.damageCards = [];
  game.attackRolls = [];
});

for (const [name, attack] of Object.entries({
  basicAttack,
  weaponAttack,
  techAttack,
})) {
  test(`a marked target takes 2 heat before the roll of a ${name}`, async () => {
    await attack({ actor: target.actor });

    assert.equal(game.damageCards.length, 1);
    assert.deepEqual(game.damageCards[0].targetIds, ["target"]);
    assert.deepEqual(game.damageCards[0].damage, [{ type: "Heat", val: "2" }]);
    assert.deepEqual(game.attackRolls, [{ damageCards: 1 }]);
  });
}

test("a canceled attack posts no heat", async () => {
  await weaponAttack({ actor: target.actor, canceled: true });

  assert.deepEqual(game.damageCards, []);
});

test("other characters take no heat", async () => {
  await weaponAttack({ actor: addTarget({ id: "other" }).actor });

  assert.deepEqual(game.damageCards, []);
});

test("nothing is posted when the setting is off", async () => {
  game.settings.set(MODULE_ID, "shrikeCode", false);

  await weaponAttack({ actor: target.actor });

  assert.deepEqual(game.damageCards, []);
});

test("the attack goes on without a token to damage", async () => {
  canvas.tokens.clear();

  await weaponAttack({ actor: target.actor });

  assert.match(ui.notifications.list[0].text, /^Shrike Code: target takes 2/);
  assert.equal(game.attackRolls.length, 1);
});
