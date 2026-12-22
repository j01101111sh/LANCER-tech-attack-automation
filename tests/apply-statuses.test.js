import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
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

const SYSTEM_UPGRADE = {
  name: "H0R_OS System Upgrade I",
  system: { lid: "ms_h0r_os_system_upgrade_i" },
};
const CHOMOLUNGMA = { name: "Chomolungma", system: { lid: "mf_chomolungma" } };

/** Makes an invade against tokens, each given with whether it was hit. */
function invade(results, { item, action, attacker = addActor() } = {}) {
  return techAttack({
    actor: attacker,
    item,
    data: {
      invade: true,
      action: action && { name: action },
      effect: action ? "Effect" : "",
      hit_results: results.map(([target, hit]) => ({ target, hit })),
    },
  });
}

const getButton = (message) =>
  render(message).querySelector(".apply-statuses-btn");
const getUndoButton = (message) =>
  render(message).querySelector(".undo-statuses-btn");

const statusesOf = (token) => [...token.actor.statuses].sort();

beforeEach(() => {
  setupFoundry();
  initApplyStatusesHooks();
});

test("a player's statuses are applied by the GM, only to targets that were hit", async () => {
  connectGM();
  const hit = addTarget({ id: "hit" });
  const missed = addTarget({ id: "missed" });
  const message = await invade([
    [hit, true],
    [missed, false],
  ]);

  await click(getButton(message));

  assert.deepEqual(statusesOf(hit), ["impaired", "slow"]);
  assert.deepEqual(statusesOf(missed), []);
  assert.deepEqual(ui.notifications.list, []);
});

test("no GM is needed when the user owns the targets", async () => {
  const target = addTarget({ id: "target", isOwner: true });

  await click(getButton(await invade([[target, true]])));

  assert.deepEqual(statusesOf(target), ["impaired", "slow"]);
});

test("without a GM, the user is warned and the button stays usable", async () => {
  const target = addTarget({ id: "target" });
  const button = getButton(await invade([[target, true]]));

  await click(button);

  assert.deepEqual(statusesOf(target), []);
  assert.match(ui.notifications.list[0].text, /A GM must be online/);
  assert.equal(button.disabled, false);
});

test("a GM who doesn't answer leaves the button usable", async () => {
  connectGM().query = async () => {
    throw new Error("timeout");
  };
  const button = getButton(await invade([[addTarget({ id: "target" }), true]]));

  await click(button);

  assert.equal(ui.notifications.list[0].type, "error");
  assert.equal(button.disabled, false);
});

test("a miss has no button and no Fragment Signal text", async () => {
  const message = await invade([[addTarget({ id: "target" }), false]]);

  assert.equal(getButton(message), null);
  assert.ok(!message.content.includes("Fragment Signal"));
});

test("without targets, Fragment Signal's text stays but there is no button", async () => {
  const message = await invade([]);

  assert.equal(getButton(message), null);
  assert.ok(message.content.includes("Fragment Signal"));
});

test("Eject Power Cores applies Jammed", async () => {
  const target = addTarget({ id: "target", isOwner: true });
  const message = await invade([[target, true]], {
    item: SYSTEM_UPGRADE,
    action: "Eject Power Cores",
  });

  await click(getButton(message));

  assert.deepEqual(statusesOf(target), ["jammed"]);
});

test("Terrify applies Impaired", async () => {
  const target = addTarget({ id: "target", isOwner: true });
  const message = await invade([[target, true]], {
    item: { system: { lid: "ms_hunter_logic_suite" } },
    action: "Terrify",
  });

  await click(getButton(message));

  assert.deepEqual(statusesOf(target), ["impaired"]);
});

for (const [action, lid] of [
  ["Logic Bomb", "ms_viral_logic_suite"],
  ["Smite", "ms_smite"],
]) {
  test(`${action} has no button before a character fails its save`, async () => {
    const target = addTarget({ id: "target", isOwner: true });
    const item = { system: { lid } };

    const message = await invade([[target, true]], { item, action });

    assert.equal(getButton(message), null);
  });
}

test("Balance Control Lockout applies Prone, or Immobilized if already Prone", async () => {
  connectGM();
  const standing = addTarget({ id: "standing" });
  const prone = addTarget({ id: "prone", statuses: ["prone"] });
  const message = await invade(
    [
      [standing, true],
      [prone, true],
    ],
    { item: CHOMOLUNGMA, action: "Balance Control Lockout" },
  );
  // A second copy of the message, such as a chat popout
  const otherCopy = getButton(message);

  await click(getButton(message));
  await click(otherCopy);

  assert.deepEqual(statusesOf(standing), ["prone"]);
  assert.deepEqual(statusesOf(prone), ["immobilized", "prone"]);
  assert.equal(getButton(message).disabled, true);
  assert.match(getButton(message).textContent, /Statuses Applied/);
});

test("Slowed uses the ID from the world's compendium", async () => {
  setupFoundry({ statuses: [{ _id: "old", system: { lid: "slowed" } }] });
  initApplyStatusesHooks();
  const target = addTarget({ id: "target", isOwner: true });

  await click(getButton(await invade([[target, true]])));

  assert.deepEqual(statusesOf(target), ["impaired", "slowed"]);
});

test("one failed target doesn't stop the others", async () => {
  const broken = addTarget({ id: "broken", isOwner: true });
  broken.actor.toggleStatusEffect = async () => {
    throw new Error("broken");
  };
  const working = addTarget({ id: "working", isOwner: true });

  await click(
    getButton(
      await invade([
        [broken, true],
        [working, true],
      ]),
    ),
  );

  assert.deepEqual(statusesOf(working), ["impaired", "slow"]);
  assert.match(ui.notifications.list[0].text, /broken/);
});

test("deleted targets are reported and the button stays usable", async () => {
  const button = getButton(await invade([[addTarget({ id: "target" }), true]]));
  canvas.tokens.clear();

  await click(button);

  assert.match(ui.notifications.list[0].text, /no longer exist/);
  assert.equal(button.disabled, false);
});

test("only the GM and the attacking player see the button", async () => {
  const message = await invade([[addTarget({ id: "target" }), true]]);
  assert.ok(getButton(message));

  game.user = { id: "other", isGM: false, targets: new Set() };
  assert.equal(getButton(message), null);

  game.user = { id: "gm", isGM: true, targets: new Set() };
  assert.ok(getButton(message));
});

test("other tech attacks don't get the button", async () => {
  const target = addTarget({ id: "target" });
  await invade([[target, true]]);

  const other = await invade([[target, true]], {
    item: SYSTEM_UPGRADE,
    action: "Something Else",
  });

  assert.equal(getButton(other), null);
});

for (const setting of ["applyStatuses", "fragmentSignal"]) {
  test(`there is no button when the ${setting} setting is off`, async () => {
    game.settings.set(MODULE_ID, setting, false);

    const message = await invade([[addTarget({ id: "target" }), true]]);

    assert.equal(getButton(message), null);
  });
}

/** Makes an invade that hits, applies its statuses and continues as the GM. */
async function applyThenBecomeGM(...targets) {
  const gm = connectGM();
  const message = await invade(targets.map((target) => [target, true]));
  await click(getButton(message));
  game.user = gm;
  return message;
}

test("the GM can undo, which makes the Apply button usable again", async () => {
  const target = addTarget({ id: "target" });
  const message = await applyThenBecomeGM(target);

  await click(getUndoButton(message));

  assert.deepEqual(statusesOf(target), []);
  assert.equal(getUndoButton(message), null);
  assert.equal(getButton(message).disabled, false);

  await click(getButton(message));
  assert.deepEqual(statusesOf(target), ["impaired", "slow"]);
});

test("players don't see the undo button", async () => {
  const target = addTarget({ id: "target", isOwner: true });
  const message = await invade([[target, true]]);

  await click(getButton(message));

  assert.equal(getUndoButton(message), null);
});

test("there is nothing to undo before the statuses are applied", async () => {
  const message = await invade([[addTarget({ id: "target" }), true]]);
  game.user = connectGM();

  assert.equal(getUndoButton(message), null);
});

test("undo keeps statuses that the target already had", async () => {
  const target = addTarget({ id: "target", statuses: ["slow", "prone"] });
  const message = await applyThenBecomeGM(target);
  assert.deepEqual(statusesOf(target), ["impaired", "prone", "slow"]);

  await click(getUndoButton(message));

  assert.deepEqual(statusesOf(target), ["prone", "slow"]);
});

test("undo keeps a status that was removed and added again by hand", async () => {
  const target = addTarget({ id: "target" });
  const message = await applyThenBecomeGM(target);
  await [...target.actor.effects.values()]
    .find((effect) => effect.status === "slow")
    .delete();
  await target.actor.toggleStatusEffect("slow", { active: true });

  await click(getUndoButton(message));

  assert.deepEqual(statusesOf(target), ["slow"]);
});

test("undo skips targets that were deleted", async () => {
  const deleted = addTarget({ id: "deleted" });
  const target = addTarget({ id: "target" });
  const message = await applyThenBecomeGM(deleted, target);
  canvas.tokens.delete("deleted");

  await click(getUndoButton(message));

  assert.deepEqual(statusesOf(target), []);
  assert.deepEqual(ui.notifications.list, []);
  assert.equal(getUndoButton(message), null);
});

test("undo can be tried again for a target that failed", async () => {
  const broken = addTarget({ id: "broken" });
  const working = addTarget({ id: "working" });
  const message = await applyThenBecomeGM(broken, working);
  const [effect] = broken.actor.effects.values();
  const originalDelete = effect.delete;
  effect.delete = async () => {
    throw new Error("broken");
  };

  await click(getUndoButton(message));

  assert.deepEqual(statusesOf(working), []);
  assert.match(ui.notifications.list[0].text, /broken/);

  effect.delete = originalDelete;
  await click(getUndoButton(message));

  assert.deepEqual(statusesOf(broken), []);
  assert.equal(getUndoButton(message), null);
});

test("a target that only got some of its statuses can be undone", async () => {
  const target = addTarget({ id: "target" });
  const { toggleStatusEffect } = target.actor;
  target.actor.toggleStatusEffect = function (statusId, options) {
    if (statusId === "slow") throw new Error("broken");
    return toggleStatusEffect.call(this, statusId, options);
  };
  const message = await applyThenBecomeGM(target);
  assert.deepEqual(statusesOf(target), ["impaired"]);

  await click(getUndoButton(message));

  assert.deepEqual(statusesOf(target), []);
});
