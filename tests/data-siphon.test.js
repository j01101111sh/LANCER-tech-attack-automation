import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initDataSiphonHooks } from "../scripts/actions/data-siphon.js";
import {
  DISPOSITIONS,
  MessageMock,
  addActor,
  addTarget,
  createMessage,
  setupFoundry,
  techAttack,
} from "./helpers/foundry.js";

const MODULE_ID = "lancer-tech-attack-automation";
const CHOMOLUNGMA = {
  name: "Chomolungma",
  type: "frame",
  system: { lid: "mf_chomolungma" },
};
const { HOSTILE, NEUTRAL, FRIENDLY } = DISPOSITIONS;

/** Makes a tech attack with the actor added by `addActor()`. */
function attack() {
  return techAttack({ actor: game.actors.get("attacker") });
}

/** Renders a message and returns its element. */
function render(message) {
  const html = document.createElement("li");
  html.innerHTML = `<div class="message-content">
    <div class="lancer-header"></div>
  </div>`;
  Hooks.callAll("renderChatMessageHTML", message, html, {});
  return html;
}

function getButton(message) {
  return render(message).querySelector(".data-siphon-btn");
}

/** Clicks a button and waits for its async handler to finish. */
async function click(button) {
  button.click();
  await new Promise((resolve) => setImmediate(resolve));
}

beforeEach(() => {
  setupFoundry();
  initDataSiphonHooks();
});

test("the button scans every hostile target", async () => {
  const attacker = addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy-1" });
  addTarget({ id: "enemy-2" });

  await click(getButton(await attack()));

  assert.deepEqual(attacker.scannedTokenIds, ["enemy-1", "enemy-2"]);
});

test("only hostile targets are saved", async () => {
  addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy", disposition: HOSTILE });
  addTarget({ id: "bystander", disposition: NEUTRAL });
  addTarget({ id: "ally", disposition: FRIENDLY });

  assert.deepEqual((await attack()).getFlag(MODULE_ID, "dataSiphonTargetIds"), [
    "enemy",
  ]);
});

test("a hostile attacker can scan friendly targets", async () => {
  addActor({ items: [CHOMOLUNGMA], disposition: HOSTILE });
  addTarget({ id: "enemy", disposition: HOSTILE });
  addTarget({ id: "pc", disposition: FRIENDLY });

  assert.deepEqual((await attack()).getFlag(MODULE_ID, "dataSiphonTargetIds"), [
    "pc",
  ]);
});

test("there is no button without a hostile target", async () => {
  addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "ally", disposition: FRIENDLY });

  assert.equal(getButton(await attack()), null);
});

test("there is no button for attackers without the trait", async () => {
  addActor({
    items: [{ name: "Everest", type: "frame", system: { lid: "mf_everest" } }],
  });
  addTarget({ id: "enemy" });

  assert.equal(getButton(await attack()), null);
});

test("the GM can use the button on a player's attack", async () => {
  addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy" });
  const message = await attack();
  game.user = { id: "gm", isGM: true, targets: new Set() };

  assert.ok(getButton(message));
});

test("another player who owns the attacker can't see the button", async () => {
  addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy" });
  const message = await attack();
  game.user = { id: "other", isGM: false, targets: new Set() };

  assert.equal(getButton(message), null);
});

test("a user who doesn't own the attacker can't see the button", async () => {
  addActor({ items: [CHOMOLUNGMA], isOwner: false });
  addTarget({ id: "enemy" });

  assert.equal(getButton(await attack()), null);
});

test("the button can only be used once per attack", async () => {
  const attacker = addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy" });
  const message = await attack();
  // A second copy of the message, such as a chat popout
  const otherCopy = getButton(message);

  await click(getButton(message));
  await click(otherCopy);

  assert.deepEqual(attacker.scannedTokenIds, ["enemy"]);
  const rerendered = getButton(message);
  assert.equal(rerendered.disabled, true);
  assert.match(rerendered.textContent, /Data Siphon Used/);
});

test("the button stays usable when no target is on the scene", async () => {
  const attacker = addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy" });
  const message = await attack();
  canvas.tokens.clear();
  const button = getButton(message);

  await click(button);

  assert.deepEqual(attacker.scannedTokenIds, []);
  assert.equal(button.disabled, false);
  assert.equal(message.getFlag(MODULE_ID, "dataSiphonUsed"), undefined);
  assert.equal(ui.notifications.list.length, 1);
});

test("targets that aren't NPCs are skipped with a warning", async () => {
  const attacker = addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy-pc", isNpc: false });
  addTarget({ id: "enemy-npc" });

  await click(getButton(await attack()));

  assert.deepEqual(attacker.scannedTokenIds, ["enemy-npc"]);
  assert.match(ui.notifications.list[0].text, /enemy-pc can't be scanned/);
});

test("scan results are public, even when the user rolls privately", async () => {
  const attacker = addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy" });
  let card;
  attacker.beginScanFlow = async () => {
    card = createMessage({
      content: '<div class="scan-result"></div>',
      speaker: { actor: "attacker" },
      whisper: ["gm"],
      blind: true,
    });
  };

  await click(getButton(await attack()));

  assert.deepEqual(card._source.whisper, []);
  assert.equal(card._source.blind, false);
  assert.equal(card.getFlag(MODULE_ID, "scannedTokenId"), "enemy");
});

test("a scan card's crosshair pings the scanned token", async () => {
  const token = addTarget({ id: "enemy" });
  const card = new MessageMock({
    flags: { [MODULE_ID]: { scannedTokenId: "enemy" } },
  });

  await click(render(card).querySelector(".ping-target-btn"));

  assert.deepEqual(canvas.pings, [token.center]);
});

test("the scan's journal entry is saved without opening", async () => {
  const attacker = addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy" });
  let renders = 0;
  class Sheet {
    rendered = false;
    render() {
      renders += 1;
    }
  }
  const existing = { folder: { name: "SCAN Database" }, sheet: new Sheet() };
  const created = { name: "SCAN: enemy", sheet: new Sheet() };
  game.journal.push(existing);
  attacker.beginScanFlow = async () => {
    Hooks.callAll("createJournalEntry", created, {}, game.user.id);
    existing.sheet.render(true);
    created.sheet.render(true);
  };

  await click(getButton(await attack()));
  assert.equal(renders, 0);

  // Entries open normally again after the scan
  existing.sheet.render(true);
  created.sheet.render(true);
  assert.equal(renders, 2);
});

test("a renamed Chomolungma still has the trait", async () => {
  addActor({ items: [{ ...CHOMOLUNGMA, name: "Everest Mk II" }] });
  addTarget({ id: "enemy" });

  assert.ok(getButton(await attack()));
});

test("a homebrew item named Data Siphon has the trait", async () => {
  addActor({ items: [{ name: "Data Siphon", system: { lid: "custom" } }] });
  addTarget({ id: "enemy" });

  assert.ok(getButton(await attack()));
});

test("messages outside a tech attack don't get the button", async () => {
  const attacker = addActor({ items: [CHOMOLUNGMA] });
  addTarget({ id: "enemy" });
  await attack();

  const weaponAttack = createMessage({
    content: "ATTACK :: Rifle",
    speaker: { actor: attacker.id },
    flags: { lancer: { attackData: { attackerUuid: attacker.uuid } } },
  });

  assert.equal(getButton(weaponAttack), null);
});
