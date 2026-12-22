import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { initBalanceControlLockoutHooks } from "../scripts/actions/balance-control-lockout.js";
import { initEjectPowerCoresHooks } from "../scripts/actions/eject-power-cores.js";
import { initFragmentSignalHooks } from "../scripts/actions/fragment-signal.js";
import { createMessage, setupFoundry, statusLink } from "./helpers/foundry.js";

const EJECT_POWER_CORES =
  "INVADE :: Eject Power Cores Your target becomes Jammed until the end of their next turn.";
const BALANCE_CONTROL_LOCKOUT =
  "INVADE :: Balance Control Lockout Push your target 2 spaces and knock them Prone. If they are already Prone, they become Immobilized.";

beforeEach(() => {
  setupFoundry();
  initBalanceControlLockoutHooks();
  initEjectPowerCoresHooks();
  initFragmentSignalHooks();
});

test("Fragment Signal is added to a basic invade with both statuses linked", () => {
  const { content } = createMessage({ content: "INVADE :: TECH ATTACK" });

  assert.ok(content.startsWith("INVADE :: TECH ATTACK"));
  assert.ok(content.includes("Fragment Signal"));
  assert.ok(content.includes(statusLink("id-impaired", "Impaired")));
  assert.ok(content.includes(statusLink("id-slowed", "Slowed")));
});

test("Eject Power Cores links Jammed", () => {
  const { content } = createMessage({ content: EJECT_POWER_CORES });

  assert.equal(
    content,
    EJECT_POWER_CORES.replace("Jammed", statusLink("id-jammed", "Jammed")),
  );
});

test("Balance Control Lockout links Prone and Immobilized once each", () => {
  const { content } = createMessage({ content: BALANCE_CONTROL_LOCKOUT });

  assert.equal(
    content,
    BALANCE_CONTROL_LOCKOUT.replace(
      "Prone",
      statusLink("id-prone", "Prone"),
    ).replace("Immobilized", statusLink("id-immobilized", "Immobilized")),
  );
});

test("other messages are left alone", () => {
  const content = "INVADE :: Something Else The target is Jammed and Prone.";

  assert.equal(createMessage({ content }).content, content);
});

test("messages from other users are left alone", () => {
  const message = createMessage({ content: EJECT_POWER_CORES }, "someone-else");

  assert.equal(message.content, EJECT_POWER_CORES);
});
