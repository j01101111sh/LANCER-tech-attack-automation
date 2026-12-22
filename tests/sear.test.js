import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initSearHooks } from "../scripts/actions/sear.js";
import { MODULE_ID } from "../scripts/settings.js";
import {
  addActor,
  addTarget,
  click,
  invade,
  render,
  setupFoundry,
} from "./helpers/foundry.js";

const LID = "ms_smite";

const getButton = (message) => render(message).querySelector(".sear-btn");
const cardsOf = (type) =>
  game.damageCards.filter(({ damage }) => damage[0].type === type);
const heatOf = () => cardsOf("Heat").map(({ damage }) => damage[0].val);

let attacker, target, listed;

/** Answers the window with the preselected characters and some changes. */
function answerWindow(changes = {}) {
  foundry.applications.api.DialogV2.input = async ({ content }) => {
    const inputs = [...content.querySelectorAll("input")];
    listed = Object.fromEntries(
      inputs.map((i) => [i.name, i.hasAttribute("checked")]),
    );
    return changes && { ...listed, ...changes };
  };
}

const sear = (options) =>
  invade(target, {
    lid: LID,
    action: "Sear",
    actor: attacker.actor,
    ...options,
  });

beforeEach(() => {
  setupFoundry();
  initSearHooks();
  target = addTarget({ id: "target", position: 5 });
  attacker = addTarget({ id: "me", isOwner: true, position: 6 });
  answerWindow();
});

test("adjacent characters of Size 1 or larger add heat to a single card", async () => {
  addTarget({ id: "near", position: 4 });
  addTarget({ id: "small", position: 4, actorSize: 0.5 });
  addTarget({ id: "mine", position: 4, type: "deployable" });
  addTarget({ id: "far", position: 7 });
  const message = await sear();
  assert.deepEqual(heatOf(), []);

  await click(getButton(message));

  assert.deepEqual(listed, {
    near: true,
    small: false,
    mine: false,
    me: true,
    far: false,
  });
  assert.deepEqual(heatOf(), ["6"]);
  assert.deepEqual(cardsOf("Heat")[0].targetIds, ["target"]);
  assert.equal(getButton(message).disabled, true);
});

test("the extra heat is at most 6", async () => {
  for (const id of ["a", "b", "c", "d"]) addTarget({ id, position: 4 });

  await click(getButton(await sear()));

  assert.deepEqual(heatOf(), ["8"]);
});

test("the count can be changed before the roll", async () => {
  answerWindow({ me: false });

  await click(getButton(await sear()));

  assert.deepEqual(heatOf(), ["2"]);
});

test("closing the window rolls nothing", async () => {
  answerWindow(null);
  const message = await sear();

  await click(getButton(message));

  assert.deepEqual(heatOf(), []);
  assert.equal(getButton(message).disabled, false);
});

for (const action of ["Sear", "Smite"]) {
  test(`${action} rolls the attacker's own damage when it hits`, async () => {
    await invade(target, { lid: LID, action, actor: attacker.actor });

    const [card] = cardsOf("Energy");
    assert.deepEqual(card.damage, [{ type: "Energy", val: "1d6" }]);
    assert.deepEqual(card.targetIds, ["me"]);
    assert.equal(card.ap, true);
  });

  test(`${action} deals no damage to the attacker when it misses`, async () => {
    await invade(target, {
      lid: LID,
      action,
      actor: attacker.actor,
      hit: false,
    });

    assert.deepEqual(game.damageCards, []);
  });
}

test("a miss has no button", async () => {
  assert.equal(getButton(await sear({ hit: false })), null);
});

test("it is a normal invade when the setting is off", async () => {
  game.settings.set(MODULE_ID, "sear", false);

  const message = await sear();

  assert.equal(getButton(message), null);
  assert.deepEqual(heatOf(), ["2"]);
  assert.deepEqual(cardsOf("Energy"), []);
});

test("the user is told when the attacker has no token to damage", async () => {
  const actor = addActor({ hasToken: false });
  await invade(target, { lid: LID, action: "Smite", actor });

  assert.match(ui.notifications.list[0].text, /^Smite: attacker takes 1d6 AP/);
});
