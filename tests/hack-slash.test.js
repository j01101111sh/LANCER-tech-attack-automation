import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initHackSlashHooks } from "../scripts/actions/hack-slash.js";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { MODULE_ID } from "../scripts/settings.js";
import {
  addTarget,
  connectGM,
  invade,
  settle,
  setupFoundry,
  techAttack,
  weaponAttack,
} from "./helpers/foundry.js";

const HACK_SLASH = { lid: "t_hacker", action: "Hack./Slash" };

const isMarked = () =>
  [...target.actor.effects].some((e) => e.name.startsWith("Hack./Slash"));

let target;

beforeEach(async () => {
  setupFoundry();
  initApplyStatusesHooks();
  initHackSlashHooks();
  game.user = connectGM();
  target = addTarget({ id: "target" });
  await invade(target, HACK_SLASH);
  game.attackRolls = [];
});

test("the target is warned before a tech attack, but can still make it", async () => {
  await weaponAttack({ actor: target.actor });
  assert.deepEqual(ui.notifications.list, []);

  await techAttack({ actor: target.actor });

  assert.match(ui.notifications.list[0].text, /^Hack\.\/Slash: target can't/);
  assert.equal(game.attackRolls.length, 2);
});

test("other characters aren't warned", async () => {
  await techAttack({ actor: addTarget({ id: "other" }).actor });

  assert.deepEqual(ui.notifications.list, []);
});

for (const status of ["shutdown", "shut down", "shut-down"]) {
  test(`getting the status "${status}" ends it`, async () => {
    await target.actor.toggleStatusEffect("jammed", { active: true });
    await settle();
    assert.equal(isMarked(), true);

    await target.actor.toggleStatusEffect(status, { active: true });
    await settle();

    assert.equal(isMarked(), false);
  });
}

test("nothing happens when the setting is off", async () => {
  game.settings.set(MODULE_ID, "hackSlash", false);

  await techAttack({ actor: target.actor });
  await target.actor.toggleStatusEffect("shutdown", { active: true });
  await settle();

  assert.deepEqual(ui.notifications.list, []);
  assert.equal(isMarked(), true);
});
