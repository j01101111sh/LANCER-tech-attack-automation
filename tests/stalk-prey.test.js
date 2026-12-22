import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initStalkPreyHooks } from "../scripts/actions/stalk-prey.js";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { initMarkHooks } from "../scripts/marks.js";
import { initStatusExpiryHooks } from "../scripts/status-expiry.js";
import {
  addTarget,
  clickApplyDamage,
  connectGM,
  createMessage,
  invade,
  setupFoundry,
  startCombat,
  weaponAttack,
} from "./helpers/foundry.js";

const STALK_PREY = { lid: "ms_hunter_logic_suite", action: "Stalk Prey" };

const namesOf = (token) => [...token.actor.effects].map((e) => e.name);

let attacker, target, other;

const stalk = (prey, user = attacker) =>
  invade(prey, { ...STALK_PREY, actor: user.actor });

/** Applies Lancer's damage card from one character to another. */
function damage(from, to, type = "Kinetic", speaker = { actor: from.id }) {
  const flags = { lancer: { damageData: {} } };
  const message = createMessage({ speaker, flags });
  return clickApplyDamage({ message, damage: [{ type, val: "3" }] }, to);
}

beforeEach(() => {
  setupFoundry();
  initMarkHooks();
  initApplyStatusesHooks();
  initStatusExpiryHooks();
  initStalkPreyHooks();
  connectGM();
  attacker = addTarget({ id: "me", isOwner: true, heat: { value: 0 } });
  target = addTarget({ id: "target" });
  other = addTarget({ id: "other", isOwner: true });
  game.user.targets.clear();
});

test("the target gets an effect that names the attacker and has no turn limit", async () => {
  const combat = startCombat(target);
  await stalk(target);

  await combat.activate(target);
  await combat.nextTurn();

  assert.deepEqual(namesOf(target), ["Stalk Prey (me)"]);
});

test("a new target replaces the earlier one, but not another attacker's", async () => {
  const second = addTarget({ id: "second" });
  await stalk(target);
  await stalk(second, other);

  await stalk(other);

  assert.deepEqual(namesOf(target), []);
  assert.deepEqual(namesOf(other), ["Stalk Prey (me)"]);
  assert.deepEqual(namesOf(second), ["Stalk Prey (other)"]);
  assert.deepEqual(ui.notifications.list, []);
});

test("it ends when the target damages the attacker", async () => {
  await stalk(target);

  await damage(target, attacker);

  assert.deepEqual(namesOf(target), []);
  assert.equal(attacker.actor.system.hp.value, 7);
});

test("the target is also found by its token", async () => {
  await stalk(target);

  await damage(target, attacker, "Kinetic", { actor: "base", token: "target" });

  assert.deepEqual(namesOf(target), []);
});

for (const [description, apply] of [
  ["someone else damages the attacker", () => damage(other, attacker)],
  ["the target damages someone else", () => damage(target, other)],
  ["the attacker only takes heat", () => damage(target, attacker, "Heat")],
]) {
  test(`it stays when ${description}`, async () => {
    await stalk(target);

    await apply();

    assert.deepEqual(namesOf(target), ["Stalk Prey (me)"]);
  });
}

test("the user is told to remove it when no GM is online", async () => {
  await stalk(target);
  game.users.activeGM = null;

  await damage(target, attacker);

  assert.match(ui.notifications.list[0].text, /^Stalk Prey: .* has ended/);
});

test("the target is reminded when it attacks the attacker", async () => {
  await stalk(target);
  game.user.targets.add(attacker);

  await weaponAttack({ actor: target.actor });

  assert.match(ui.notifications.list[0].text, /target treats me as Invisible/);
});
