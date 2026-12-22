import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  addActor,
  setupFoundry,
  statusLink,
  techAttack,
} from "./helpers/foundry.js";

const SYSTEM_UPGRADE = {
  name: "H0R_OS System Upgrade I",
  system: { lid: "ms_h0r_os_system_upgrade_i" },
};
const CHOMOLUNGMA = {
  name: "Chomolungma",
  system: { lid: "mf_chomolungma" },
};
const EJECT_POWER_CORES = {
  name: "Eject Power Cores",
  detail: "Your target becomes Jammed until the end of their next turn.",
};
const BALANCE_CONTROL_LOCKOUT = {
  name: "Balance Control Lockout",
  detail:
    "Push your target 2 spaces and knock them Prone. If they are already Prone, they become Immobilized.",
};

/** Makes an invade and returns the content of its chat message. */
async function invade({ item, action, title = action?.name ?? "TECH ATTACK" }) {
  const message = await techAttack({
    actor: addActor(),
    item,
    data: { title, invade: true, action, effect: action?.detail ?? "" },
  });
  return message.content;
}

beforeEach(() => setupFoundry());

for (const title of ["TECH ATTACK", "My custom title"]) {
  test(`Fragment Signal is added to a basic invade titled "${title}"`, async () => {
    const content = await invade({ title });

    assert.ok(content.includes("Fragment Signal"));
    assert.ok(content.includes(statusLink("id-impaired", "Impaired")));
    assert.ok(content.includes(statusLink("id-slowed", "Slowed")));
  });
}

test("Fragment Signal links Slowed under its older ID", async () => {
  setupFoundry({
    statuses: [{ _id: "old", name: "Slowed", system: { lid: "slowed" } }],
  });

  assert.ok((await invade({})).includes(statusLink("old", "Slowed")));
});

test("Fragment Signal uses bold text when the world has no statuses", async () => {
  setupFoundry({ statuses: [] });

  const content = await invade({});

  assert.ok(content.includes("<strong>Impaired</strong>"));
  assert.ok(content.includes("<strong>Slowed</strong>"));
});

test("Fragment Signal isn't added to a tech attack that isn't an invade", async () => {
  const { content } = await techAttack({ actor: addActor() });

  assert.ok(!content.includes("Fragment Signal"));
});

for (const [description, changes] of [
  ["", {}],
  [" with a custom title", { title: "My custom title" }],
  [" on a renamed item", { item: { ...SYSTEM_UPGRADE, name: "Renamed" } }],
]) {
  test(`Eject Power Cores links Jammed${description}`, async () => {
    const content = await invade({
      item: SYSTEM_UPGRADE,
      action: EJECT_POWER_CORES,
      ...changes,
    });

    assert.ok(content.includes(statusLink("id-jammed", "Jammed")));
  });
}

for (const [description, changes] of [
  ["", {}],
  [" with a custom title", { title: "My custom title" }],
  [" on a renamed frame", { item: { ...CHOMOLUNGMA, name: "Renamed" } }],
]) {
  test(`Balance Control Lockout links Prone and Immobilized once each${description}`, async () => {
    const content = await invade({
      item: CHOMOLUNGMA,
      action: BALANCE_CONTROL_LOCKOUT,
      ...changes,
    });

    const expected = BALANCE_CONTROL_LOCKOUT.detail
      .replace("Prone", statusLink("id-prone", "Prone"))
      .replace("Immobilized", statusLink("id-immobilized", "Immobilized"));
    assert.ok(content.includes(expected));
  });
}

for (const { lid, name, status, detail } of [
  {
    lid: "ms_hunter_logic_suite",
    name: "Terrify",
    status: "Impaired",
    detail:
      "Until the end of their next turn, they become Impaired and cannot make any voluntary movements that bring them closer to you.",
  },
  {
    lid: "ms_viral_logic_suite",
    name: "Logic Bomb",
    status: "Slowed",
    detail:
      "All characters of your choice within burst 2 of your target must succeed on a Systems save or become Slowed.",
  },
  {
    lid: "ms_smite",
    name: "Smite",
    status: "Stunned",
    detail:
      "Your target must succeed on a Systems save or become Stunned. Each character can only be Stunned by this effect once per scene.",
  },
]) {
  test(`${name} links ${status} once`, async () => {
    const content = await invade({
      item: { name: "Renamed", system: { lid } },
      action: { name, detail },
    });

    const link = statusLink(`id-${status.toLowerCase()}`, status);
    assert.ok(content.includes(detail.replace(status, link)));
  });
}

test("statuses are found by ID when they have been renamed", async () => {
  setupFoundry({
    statuses: [{ _id: "de", name: "Gestört", system: { lid: "jammed" } }],
  });

  const content = await invade({
    item: SYSTEM_UPGRADE,
    action: EJECT_POWER_CORES,
  });

  assert.ok(content.includes(statusLink("de", "Jammed")));
});

test("the effect is unchanged when the world has no statuses", async () => {
  setupFoundry({ statuses: [] });

  const content = await invade({
    item: SYSTEM_UPGRADE,
    action: EJECT_POWER_CORES,
  });

  assert.ok(content.includes(EJECT_POWER_CORES.detail));
});

test("other invades are left alone", async () => {
  const action = { name: "Something Else", detail: "They become Jammed." };

  for (const item of [SYSTEM_UPGRADE, CHOMOLUNGMA])
    assert.ok((await invade({ item, action })).includes(action.detail));
});

test("an error in the automation doesn't stop the attack", async () => {
  game.packs = null;

  assert.ok((await invade({})).includes("TECH ATTACK"));
});
