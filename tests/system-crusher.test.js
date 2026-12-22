import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initSystemCrusherHooks } from "../scripts/actions/system-crusher.js";
import { MODULE_ID } from "../scripts/settings.js";
import {
  addActor,
  addTarget,
  clickApplyDamage,
  clickRollDamage,
  setupFoundry,
  techAttack,
} from "./helpers/foundry.js";

const CHOMOLUNGMA = { name: "Chomolungma", system: { lid: "mf_chomolungma" } };
const HEAT_4 = [{ type: "Heat", val: "4" }];
const HEAT_2 = [{ type: "Heat", val: "2" }];
const BURN_4 = [{ type: "Burn", val: "4" }];

/** Uses one of the Chomolungma's invades. */
function invade(target, { action = "System Crusher", hit = true } = {}) {
  return techAttack({
    actor: addActor(),
    item: CHOMOLUNGMA,
    data: {
      invade: true,
      action: { name: action },
      effect: "Effect",
      hit_results: [{ target, hit }],
    },
  });
}

const addHeatTarget = (value, options) =>
  addTarget({
    id: "target",
    isOwner: true,
    heat: { value, max: 6 },
    ...options,
  });

const cardDamages = () => game.damageCards.map((card) => card.damage);

beforeEach(() => {
  setupFoundry();
  initSystemCrusherHooks();
});

test("a hit rolls 4 heat once", async () => {
  await invade(addHeatTarget(0));

  assert.deepEqual(cardDamages(), [HEAT_4]);
});

test("a miss rolls nothing", async () => {
  await invade(addHeatTarget(0), { hit: false });

  assert.deepEqual(cardDamages(), []);
});

test("burn is offered when the heat takes the target over its Heat Cap", async () => {
  const target = addHeatTarget(3);
  await invade(target);
  game.user.targets.clear();

  await clickApplyDamage(game.damageCards[0], target);

  assert.equal(target.actor.system.heat.value, 7);
  assert.deepEqual(cardDamages(), [HEAT_4, BURN_4]);
  assert.deepEqual(game.damageCards[1].targetIds, ["target"]);
  assert.equal(game.user.targets.size, 0);
});

for (const [description, value, options] of [
  ["only reaches its Heat Cap", 2],
  ["was already over its Heat Cap", 7],
  ["resists the heat", 3, { heatTaken: (amount) => amount / 2 }],
  ["has no Heat Cap", 0, { heat: { value: 0, max: 0 } }],
  ["can't take heat", 0, { heat: undefined, heatTaken: () => 0 }],
]) {
  test(`burn isn't offered when the target ${description}`, async () => {
    const target = addHeatTarget(value, options);
    if (!target.actor.system.heat) target.actor.damageCalc = async () => {};
    await invade(target);

    await clickApplyDamage(game.damageCards[0], target);

    assert.deepEqual(cardDamages(), [HEAT_4]);
  });
}

test("later damage from another card doesn't offer burn", async () => {
  const target = addHeatTarget(0);
  await invade(target);
  await clickApplyDamage(game.damageCards[0], target);
  await invade(target, { action: "Balance Control Lockout" });
  target.actor.system.heat.value = 5;

  await clickApplyDamage(game.damageCards[1], target);

  assert.equal(target.actor.system.heat.value, 7);
  assert.deepEqual(cardDamages(), [HEAT_4, HEAT_2]);
});

test("the Roll Damage button deals 4 heat and can lead to burn", async () => {
  game.settings.set(MODULE_ID, "invadeHeat", false);
  const target = addHeatTarget(3);

  await clickRollDamage(await invade(target), [{ target, hit: true }]);
  await clickApplyDamage(game.damageCards[0], target);

  assert.equal(game.damageWindows, 1);
  assert.deepEqual(cardDamages(), [HEAT_4, BURN_4]);
});

test("the Roll Damage button of other invades still deals 2 heat", async () => {
  game.settings.set(MODULE_ID, "invadeHeat", false);
  const target = addHeatTarget(3);
  await clickRollDamage(await invade(target));

  const other = await invade(target, { action: "Balance Control Lockout" });
  await clickRollDamage(other);

  assert.deepEqual(cardDamages(), [HEAT_4, HEAT_2]);
});

test("it is a normal invade when the setting is off", async () => {
  game.settings.set(MODULE_ID, "systemCrusher", false);
  const target = addHeatTarget(5);
  const message = await invade(target);

  await clickApplyDamage(game.damageCards[0], target);
  await clickRollDamage(message);

  assert.deepEqual(cardDamages(), [HEAT_2, HEAT_2]);
});
