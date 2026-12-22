import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initApplyStatusesHooks } from "../scripts/apply-statuses.js";
import { MODULE_ID } from "../scripts/settings.js";
import { initStatusExpiryHooks } from "../scripts/status-expiry.js";
import {
  DISPOSITIONS,
  addTarget,
  click,
  connectGM,
  invade,
  render,
  setupFoundry,
  startCombat,
  weaponAttack,
} from "./helpers/foundry.js";

const MIRAGE = { lid: "ms_neurospike", action: "Mirage" };
const { FRIENDLY } = DISPOSITIONS;

const getButton = (message) =>
  render(message).querySelector(".apply-statuses-btn");
const namesOf = (token) => [...token.actor.effects].map((e) => e.name);

let attacker, ally, target, listed;

/** Answers the window by choosing a token, or by closing it. */
function choose(id) {
  foundry.applications.api.DialogV2.input = async ({ content }) => {
    const inputs = [...content.querySelectorAll("input")];
    listed = inputs.map((input) => input.value);
    return id && { token: id };
  };
}

const useMirage = () => invade(target, { ...MIRAGE, actor: attacker.actor });

beforeEach(() => {
  setupFoundry();
  initApplyStatusesHooks();
  initStatusExpiryHooks();
  connectGM();
  attacker = addTarget({ id: "me", isOwner: true, disposition: FRIENDLY });
  ally = addTarget({ id: "ally", disposition: FRIENDLY });
  target = addTarget({ id: "target" });
  game.user.targets.clear();
  choose("ally");
});

test("the attacker chooses itself or an ally, and the target is marked", async () => {
  addTarget({ id: "mine", disposition: FRIENDLY, type: "deployable" });
  addTarget({ id: "unseen", disposition: FRIENDLY, visible: false });
  const message = await useMirage();
  assert.deepEqual(namesOf(target), []);
  assert.match(getButton(message).textContent, /Choose Character for Mirage/);

  await click(getButton(message));

  assert.deepEqual(listed, ["me", "ally"]);
  assert.deepEqual(namesOf(target), ["Mirage (ally)"]);
  assert.match([...target.actor.effects][0].description, /treats ally as/);
  assert.deepEqual([...ally.actor.statuses], []);
  assert.equal(getButton(message).disabled, true);
});

test("closing the window leaves the button usable", async () => {
  choose(null);
  const message = await useMirage();

  await click(getButton(message));

  assert.deepEqual(namesOf(target), []);
  assert.equal(getButton(message).disabled, false);
});

test("the target is reminded when it attacks that character", async () => {
  await click(getButton(await useMirage()));

  game.user.targets.add(attacker);
  await weaponAttack({ actor: target.actor });
  assert.deepEqual(ui.notifications.list, []);

  game.user.targets.add(ally);
  await weaponAttack({ actor: target.actor });
  assert.match(
    ui.notifications.list[0].text,
    /^Mirage: target treats ally as Invisible/,
  );
  assert.equal(game.attackRolls.length, 3);
});

test("there is no reminder when the setting is off", async () => {
  await click(getButton(await useMirage()));
  game.settings.set(MODULE_ID, "mirage", false);

  game.user.targets.add(ally);
  await weaponAttack({ actor: target.actor });

  assert.deepEqual(ui.notifications.list, []);
});

test("it ends at the end of the target's next turn", async () => {
  const combat = startCombat(target);
  await click(getButton(await useMirage()));

  await combat.activate(target);
  await combat.nextTurn();

  assert.deepEqual(namesOf(target), []);
});

test("names are saved as text", async () => {
  ally.name = "<img src=x>";

  await click(getButton(await useMirage()));

  const [{ description }] = target.actor.effects;
  assert.ok(description.includes("&lt;img src=x&gt;"));
});
