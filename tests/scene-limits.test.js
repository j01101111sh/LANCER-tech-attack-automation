import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initSaveHooks } from "../scripts/saves.js";
import { initSceneLimitHooks } from "../scripts/scene-limits.js";
import { MODULE_ID } from "../scripts/settings.js";
import {
  addActor,
  addTarget,
  click,
  connectGM,
  render,
  setupFoundry,
  techAttack,
} from "./helpers/foundry.js";

const CHOMOLUNGMA = { name: "Chomolungma", system: { lid: "mf_chomolungma" } };
const SYSTEM_UPGRADE = {
  name: "H0R_OS System Upgrade I",
  system: { lid: "ms_h0r_os_system_upgrade_i" },
};

/** Uses an invade on one token, which is the user's only target. */
function invade(target, item, action, { hit = true } = {}) {
  game.user.targets = new Set([target]);
  ui.notifications.list.length = 0;
  return techAttack({
    actor: addActor(),
    item,
    data: {
      invade: true,
      action: { name: action },
      effect: "Effect",
      hit_results: [{ target, hit }],
    },
  });
}

const crush = (target, options) =>
  invade(target, CHOMOLUNGMA, "System Crusher", options);
const eject = (target) => invade(target, SYSTEM_UPGRADE, "Eject Power Cores");
const smite = (target) =>
  invade(target, { system: { lid: "ms_smite" } }, "Smite");
const lockOut = (target) =>
  invade(target, CHOMOLUNGMA, "Balance Control Lockout");

/** Checks for the warning, both before the roll and on the card. */
function assertWarned(message, expected) {
  const card = message.content.includes("scene-limit-warning");
  assert.deepEqual(
    [ui.notifications.list.length > 0, card],
    [expected, expected],
  );
}

let target, other;

beforeEach(() => {
  setupFoundry();
  initSceneLimitHooks();
  target = addTarget({ id: "target" });
  other = addTarget({ id: "other" });
});

for (const [name, use] of [
  ["System Crusher", crush],
  ["Eject Power Cores", eject],
]) {
  test(`${name} warns when it is used on the same target again`, async () => {
    assertWarned(await use(target), false);
    assertWarned(await use(other), false);

    const message = await use(target);

    assertWarned(message, true);
    assert.match(
      ui.notifications.list[0].text,
      new RegExp(`^target: already hit by ${name} this scene`),
    );
  });
}

test("Smite counts every hit when its saves aren't rolled", async () => {
  game.settings.set(MODULE_ID, "rollSaves", false);
  await smite(target);

  const message = await smite(target);

  assertWarned(message, true);
  assert.match(ui.notifications.list[0].text, /^target: already hit by Smite/);
});

for (const [total, expected] of [
  [9, true],
  [10, false],
]) {
  test(`Smite ${expected ? "counts" : "doesn't count"} after a save of ${total}`, async () => {
    initSaveHooks();
    target.actor.isOwner = true;
    const message = await smite(target);
    assertWarned(await smite(target), false);

    game.statRolls = [total];
    await click(render(message).querySelector(".roll-save-btn"));

    assertWarned(await smite(target), expected);
    assertWarned(await smite(other), false);
  });
}

test("each invade has its own limit", async () => {
  await crush(target);

  assertWarned(await eject(target), false);
});

test("misses don't count, but the attacker is warned before a repeat", async () => {
  await crush(target, { hit: false });
  assertWarned(await crush(target), false);

  const miss = await crush(target, { hit: false });

  assert.equal(ui.notifications.list.length, 1);
  assert.ok(!miss.content.includes("scene-limit-warning"));
});

test("Balance Control Lockout only counts when it Immobilizes", async () => {
  await lockOut(target);
  const prone = addTarget({ id: "prone", statuses: ["prone"] });

  assertWarned(await lockOut(target), false);
  assertWarned(await lockOut(prone), false);
  assertWarned(await lockOut(prone), true);
});

test("a repeat keeps the effect and the heat", async () => {
  await crush(target);

  const message = await crush(target);

  assert.ok(message.content.includes("Effect"));
  assert.equal(game.damageCards.length, 2);
});

test("deleting the attack's card takes back its use", async () => {
  const message = await crush(target);
  game.messages.delete(message.id);

  assertWarned(await crush(target), false);
});

test("names are added to the card as text", async () => {
  target.name = "<img src=x>";
  await crush(target);

  const message = await crush(target);

  assert.ok(message.content.includes("&lt;img src=x&gt;"));
});

test("the end of a combat clears the records", async () => {
  game.user = connectGM();
  await crush(target);

  Hooks.callAll("deleteCombat", { started: false });
  assertWarned(await crush(target), true);

  Hooks.callAll("deleteCombat", { started: true });
  assertWarned(await crush(target), false);
});

test("players don't clear the records themselves", async () => {
  connectGM();
  await crush(target);

  Hooks.callAll("deleteCombat", { started: true });

  assertWarned(await crush(target), true);
});

for (const confirmed of [true, false, null]) {
  test(`the GM's reset asks first (answer: ${confirmed})`, async () => {
    foundry.applications.api.DialogV2.confirm = async () => confirmed;
    const menu = game.settings.menus.get(`${MODULE_ID}.resetSceneLimits`);
    assert.equal(menu.restricted, true);
    await crush(target);

    await new menu.type().render({ force: true });

    assertWarned(await crush(target), !confirmed);
  });
}

test("nothing is recorded or warned about when the setting is off", async () => {
  await crush(target);
  game.settings.set(MODULE_ID, "sceneLimits", false);
  assertWarned(await crush(target), false);
  await crush(other);

  game.settings.set(MODULE_ID, "sceneLimits", true);

  assertWarned(await crush(other), false);
});
