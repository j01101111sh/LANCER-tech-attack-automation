import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initAdjacentDamageHooks } from "../scripts/actions/adjacent-damage.js";
import {
  addActor,
  addTarget,
  click,
  render,
  setupFoundry,
  techAttack,
} from "./helpers/foundry.js";

const SYSTEM_UPGRADE = {
  name: "H0R_OS System Upgrade I",
  system: { lid: "ms_h0r_os_system_upgrade_i" },
};

/** Uses an invade of the H0R_OS System Upgrade on a token. */
function invade(target, { hit = true, action = "Eject Power Cores" } = {}) {
  return techAttack({
    actor: addActor(),
    item: SYSTEM_UPGRADE,
    data: {
      invade: true,
      action: { name: action },
      effect: "Effect",
      hit_results: [{ target, hit }],
    },
  });
}

const getButton = (message) =>
  render(message).querySelector(".adjacent-damage-btn");

/** The tokens listed in the window, with whether they were preselected. */
let listed;

/**
 * Answers the window like Foundry does, with the state of each checkbox.
 * @param {object} changes - Checkboxes that the user changes first.
 */
function answerWindow(changes = {}) {
  foundry.applications.api.DialogV2.input = async ({ content }) => {
    const html = document.createElement("div");
    html.innerHTML = content.outerHTML;
    const inputs = [...html.querySelectorAll("input")];
    listed = Object.fromEntries(inputs.map((i) => [i.name, i.checked]));
    return { ...listed, ...changes };
  };
}

/** The damage cards that aren't the invade's own heat. */
const energyCards = () =>
  game.damageCards.filter((card) => card.damage[0].type === "Energy");

beforeEach(() => {
  setupFoundry();
  initAdjacentDamageHooks();
  listed = null;
  answerWindow();
});

test("adjacent characters are preselected, without the target", async () => {
  const target = addTarget({ id: "target", position: 5 });
  addTarget({ id: "near", position: 4 });
  addTarget({ id: "far", position: 8 });
  addTarget({ id: "farther", position: 9 });

  await click(getButton(await invade(target)));

  assert.deepEqual(listed, { near: true, far: false });
  assert.equal(energyCards().length, 1);
  assert.deepEqual(energyCards()[0].targetIds, ["near"]);
  assert.deepEqual(energyCards()[0].damage, [{ type: "Energy", val: "2" }]);
});

test("the whole area of large targets and characters is measured", async () => {
  const target = addTarget({ id: "target", position: 5, size: 3 });
  addTarget({ id: "left", position: 2, size: 3 });
  addTarget({ id: "right", position: 8 });
  addTarget({ id: "gap", position: 9 });

  await click(getButton(await invade(target)));

  assert.deepEqual(listed, { left: true, right: true, gap: false });
});

test("the list can be changed", async () => {
  const target = addTarget({ id: "target" });
  addTarget({ id: "near", position: 1 });
  addTarget({ id: "far", position: 2 });
  answerWindow({ near: false, far: true });

  await click(getButton(await invade(target)));

  assert.deepEqual(energyCards()[0].targetIds, ["far"]);
});

test("only drones are preselected among deployables", async () => {
  const target = addTarget({ id: "target" });
  const type = "deployable";
  addTarget({ id: "drone", position: 1, type, deployableType: "Drone" });
  addTarget({ id: "mine", position: 1, type, deployableType: "Mine" });

  await click(getButton(await invade(target)));

  assert.deepEqual(listed, { drone: true, mine: false });
});

test("tokens that the user can't see aren't listed", async () => {
  const target = addTarget({ id: "target" });
  addTarget({ id: "seen", position: 1 });
  addTarget({ id: "hidden", position: 1, visible: false });

  await click(getButton(await invade(target)));

  assert.deepEqual(listed, { seen: true });
});

test("names are shown as text", async () => {
  const target = addTarget({ id: "target" });
  addTarget({ id: "near", position: 1 }).name = "<img src=x>";
  let content;
  foundry.applications.api.DialogV2.input = async (config) => {
    content = config.content.outerHTML;
    return null;
  };

  await click(getButton(await invade(target)));

  assert.ok(content.includes("&lt;img src=x&gt;"));
});

for (const [description, answer] of [
  ["closing the window", async () => null],
  ["selecting nobody", async () => ({ near: false })],
]) {
  test(`${description} deals no damage and leaves the button usable`, async () => {
    const target = addTarget({ id: "target" });
    addTarget({ id: "near", position: 1 });
    foundry.applications.api.DialogV2.input = answer;
    const button = getButton(await invade(target));

    await click(button);

    assert.deepEqual(energyCards(), []);
    assert.equal(button.disabled, false);
  });
}

test("the user is told when nobody is near", async () => {
  await click(getButton(await invade(addTarget({ id: "target" }))));

  assert.equal(listed, null);
  assert.match(ui.notifications.list[0].text, /nobody near/);
});

test("the user is told when the target is on another scene", async () => {
  const message = await invade(addTarget({ id: "target" }));
  canvas.tokens.clear();

  await click(getButton(message));

  assert.match(ui.notifications.list[0].text, /isn't on the current scene/);
});

test("misses and other invades have no button", async () => {
  const target = addTarget({ id: "target" });

  assert.equal(getButton(await invade(target, { hit: false })), null);
  const other = await invade(target, { action: "Puppet System" });
  assert.equal(getButton(other), null);
});
