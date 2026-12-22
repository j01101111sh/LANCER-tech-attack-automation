import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { MODULE_ID } from "../scripts/settings.js";
import {
  addActor,
  addTarget,
  connectGM,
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

function getButton(message) {
  const html = document.createElement("li");
  html.innerHTML = '<div class="message-content"></div>';
  Hooks.callAll("renderChatMessageHTML", message, html, {});
  return html.querySelector(".apply-statuses-btn");
}

/** Clicks a button and waits for its async handler to finish. */
async function click(button) {
  button.click();
  await new Promise((resolve) => setImmediate(resolve));
}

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
