import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { initChatCardHooks } from "../../scripts/chat-cards.js";
import { registerSceneLimitSettings } from "../../scripts/scene-limits.js";
import { registerSettings } from "../../scripts/settings.js";
import { registerTechAttackSteps } from "../../scripts/tech-attack-flow.js";

/**
 * A minimal stand-in for the parts of Foundry and the Lancer system that this
 * module uses. Call `setupFoundry()` before each test to get a clean copy.
 */

export const DISPOSITIONS = {
  SECRET: -2,
  HOSTILE: -1,
  NEUTRAL: 0,
  FRIENDLY: 1,
};

/** The world's status compendium, as Lancer builds it from the core data. */
const STATUSES = [
  {
    _id: "id-immobilized",
    name: "Immobilized",
    system: { lid: "immobilized" },
  },
  { _id: "id-impaired", name: "Impaired", system: { lid: "impaired" } },
  { _id: "id-jammed", name: "Jammed", system: { lid: "jammed" } },
  { _id: "id-prone", name: "Prone", system: { lid: "prone" } },
  { _id: "id-slowed", name: "Slowed", system: { lid: "slow" } },
  { _id: "id-stunned", name: "Stunned", system: { lid: "stunned" } },
];

const ENGLISH = JSON.parse(
  readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8"),
);

/** Finds an English text by its full key, which starts with the module's ID. */
export function getEnglish(key) {
  return key.split(".").reduce((value, part) => value?.[part], ENGLISH);
}

/**
 * Foundry's localization. Foundry shows the key or the placeholder if something is
 * missing, but this throws an error so that tests notice.
 */
const i18n = {
  format(key, data) {
    const text = getEnglish(key);
    if (typeof text !== "string") throw new Error(`Missing text: ${key}`);
    return text.replace(/\{(\w+)\}/g, (_, name) => {
      if (!(name in data)) throw new Error(`Missing ${name} for ${key}`);
      return data[name];
    });
  },
};

/** The parts of Lancer's flows that let modules add steps to them. */
class FlowMock {
  static insertStepBefore(key, newKey) {
    this.steps.splice(this.steps.indexOf(key), 0, newKey);
  }

  static insertStepAfter(key, newKey) {
    this.steps.splice(this.steps.indexOf(key) + 1, 0, newKey);
  }
}

/**
 * Lancer's damage roll, reduced to opening the damage window and printing a card
 * with the rolled damage. Windows are counted in `game.damageWindows`, and cards
 * are added to `game.damageCards`, with their chat message.
 */
function createDamageRollFlow(flowSteps) {
  flowSteps.set("setDamageTargets", async ({ data }) => {
    for (const { target } of data.hit_results) game.user.targets.add(target);
    return true;
  });
  flowSteps.set("showDamageHUD", async ({ data }) => {
    game.damageWindows += 1;
    data.damage_hud_data = { base: { total: { damage: data.damage } } };
    return true;
  });
  flowSteps.set("printDamageCard", async ({ actor, data }) => {
    const message = createMessage({
      speaker: { actor: actor.id },
      flags: { lancer: { damageData: {} } },
    });
    game.damageCards.push({
      message,
      actorId: actor.id,
      title: data.title,
      damage: data.damage_hud_data.base.total.damage,
      ...(data.ap && { ap: true }),
      targetIds: data.hit_results.map((result) => result.target.id),
    });
    return true;
  });

  return class DamageRollFlow extends FlowMock {
    static steps = ["setDamageTargets", "showDamageHUD", "printDamageCard"];

    constructor(actor, { title, invade, ap, damage, hit_results }) {
      super();
      const data = { title, invade, ap, damage, hit_results, bonus_damage: [] };
      this.state = { actor, item: null, data };
    }

    async begin() {
      for (const step of this.constructor.steps)
        if (!(await flowSteps.get(step)(this.state))) return false;
      return true;
    }
  };
}

/**
 * Lancer's stat roll, reduced to the total. Tests set the totals of the next rolls
 * in `game.statRolls`, where null stands for closing the window. The rolls that
 * were made are added to `game.statCards`.
 */
function createStatRollFlow(flowSteps) {
  flowSteps.set("showStatRollHUD", async ({ actor, data }) => {
    const total = game.statRolls.shift() ?? null;
    if (total === null) return false;
    data.result = { roll: { total } };
    const { difficulty } = data.acc_diff.base;
    game.statCards.push({ name: actor.name, path: data.path, difficulty });
    return true;
  });

  return class StatRollFlow extends FlowMock {
    static steps = ["showStatRollHUD"];

    constructor(actor, { title, path }) {
      super();
      const acc_diff = { base: { difficulty: 0 } };
      this.state = { actor, data: { title, path, acc_diff } };
    }

    async begin() {
      for (const step of this.constructor.steps)
        if (!(await flowSteps.get(step)(this.state))) return false;
      return true;
    }
  };
}

/** Waits until the async hooks that were started have finished. */
export const settle = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Runs one of Lancer's attack flows with this module's steps in it, and returns
 * the chat message it prints, if it does. Lancer's own steps are reduced to the
 * attack window, the roll, and a card with the attack's title and effect. Rolls
 * are added to `game.attackRolls`, with the number of damage cards before them.
 */
async function runAttack(
  name,
  { actor, item = null, data = {}, canceled = false },
) {
  const flowSteps = new Map();
  const flows = new Map([
    [
      "BasicAttackFlow",
      class BasicAttackFlow extends FlowMock {
        static steps = ["showAttackHUD", "rollAttacks"];
      },
    ],
    [
      "WeaponAttackFlow",
      class WeaponAttackFlow extends FlowMock {
        static steps = ["showAttackHUD", "rollAttacks"];
      },
    ],
    [
      "TechAttackFlow",
      class TechAttackFlow extends FlowMock {
        static steps = ["showAttackHUD", "rollAttacks", "printTechAttackCard"];
      },
    ],
    ["DamageRollFlow", createDamageRollFlow(flowSteps)],
    ["StatRollFlow", createStatRollFlow(flowSteps)],
  ]);
  game.flows = flows;
  registerTechAttackSteps(flowSteps, flows);

  // Lancer's window for the attack roll
  flowSteps.set("showAttackHUD", async () => !canceled);
  flowSteps.set("rollAttacks", async () => {
    game.attackRolls.push({ damageCards: game.damageCards.length });
    return true;
  });

  let message;
  flowSteps.set("printTechAttackCard", async (state) => {
    const { title, effect, invade, hit_results } = state.data;
    const targets = (hit_results ?? []).map(({ target, hit }) => ({
      uuid: target.document.uuid,
      hit,
    }));
    message = createMessage({
      content: `<h1>${title}</h1><span class="effect-text">${effect}</span>`,
      speaker: { actor: actor.id },
      flags: {
        lancer: { attackData: { attackerUuid: actor.uuid, invade, targets } },
      },
    });
    return true;
  });

  const state = {
    actor,
    item,
    data: {
      title: "TECH ATTACK",
      effect: "",
      invade: false,
      hit_results: [],
      ...data,
    },
  };
  for (const step of flows.get(name).steps) {
    if (!(await flowSteps.get(step)(state))) break;
  }
  await settle();
  return message;
}

export const techAttack = (attack) => runAttack("TechAttackFlow", attack);
export const basicAttack = (attack) => runAttack("BasicAttackFlow", attack);
export const weaponAttack = (attack) => runAttack("WeaponAttackFlow", attack);

/** Rolls a stat from the character sheet, without this module. */
export function rollFromSheet(actor, path) {
  const StatRollFlow = game.flows.get("StatRollFlow");
  return new StatRollFlow(actor, { title: "", path }).begin();
}

/** Uses an invade of an item or talent on a token. */
export function invade(
  target,
  { lid, action, hit = true, actor = addActor(), ...data },
) {
  return techAttack({
    actor,
    item: { name: action, system: { lid } },
    data: {
      invade: true,
      action: { name: action },
      effect: "Effect",
      hit_results: [{ target, hit }],
      ...data,
    },
  });
}

/**
 * Moves a token along the row of spaces, the way Foundry reports it to every client.
 * Teleports aren't measured, so they count as no spaces.
 */
export async function moveToken(
  { document: token },
  position,
  { action = "walk", method = "dragging", user = game.user, row } = {},
) {
  const { teleport } = CONFIG.Token.movement.actions[action];
  const origin = { x: token.x, y: token.y };
  const x = position * GRID_SIZE;
  const y = row === undefined ? token.y : row * GRID_SIZE;
  const spaces = teleport ? 0 : Math.abs(x - token.x) / GRID_SIZE;
  Object.assign(token, { x, y });
  const passed = { waypoints: [{ x, y, action }], spaces };
  Hooks.callAll("moveToken", token, { method, origin, passed }, {}, user);
  await settle();
}

/** The first space that a token occupies, as its position and row. */
export const placeOf = ({ document: { x, y } }) => [
  x / GRID_SIZE,
  y / GRID_SIZE,
];

/** Clicks the canvas in a space. */
export async function clickSpace(position, row = 0) {
  const { x, y } = grid.getCenterPoint({ i: row, j: position });
  const board = document.getElementById("board");
  const { MouseEvent } = document.defaultView;
  const options = { bubbles: true, clientX: x, clientY: y };
  board.dispatchEvent(new MouseEvent("pointerdown", options));
  await settle();
}

/**
 * Answers the windows that ask for a confirmation, one after the other. Each answer is
 * the button's action. The windows' contents are added to `game.placementWindows`.
 */
export function answerPlacement(...answers) {
  foundry.applications.api.DialogV2.wait = async ({ content, buttons }) => {
    game.placementWindows.push({
      text: content.textContent,
      actions: buttons.map(({ action }) => action),
    });
    return answers.shift() ?? null;
  };
}

/** The newest chat message. */
export const lastMessage = () => [...game.messages.values()].at(-1);

/** Renders a message and returns its element. */
export function render(message, content = "") {
  const html = document.createElement("li");
  html.innerHTML = `<div class="message-content">${content}</div>`;
  Hooks.callAll("renderChatMessageHTML", message, html, {});
  return html;
}

/** Clicks a button and waits for its async handler to finish. */
export async function click(button) {
  button.click();
  await settle();
}

/** Clicks Lancer's own "Roll Damage" button on an attack's card. */
export async function clickRollDamage(message, hit_results = []) {
  const html = render(message, '<button class="lancer-damage-flow"></button>');
  const button = html.querySelector(".lancer-damage-flow");
  const { attackerUuid, invade } = message.getFlag("lancer", "attackData");
  button.addEventListener("click", () => {
    const actor = [...game.actors.values()].find(
      (a) => a.uuid === attackerUuid,
    );
    const damage = invade ? [{ type: "Heat", val: "2" }] : [];
    const DamageRollFlow = game.flows.get("DamageRollFlow");
    new DamageRollFlow(actor, {
      title: "DAMAGE",
      invade,
      damage,
      hit_results,
    }).begin();
  });
  await click(button);
}

/** Clicks the button on Lancer's damage card that damages a target. */
export async function clickApplyDamage({ message, damage }, token) {
  const html = render(
    message,
    `<div data-target="${token.document.uuid}"><button class="lancer-damage-apply"></button></div>`,
  );
  const button = html.querySelector(".lancer-damage-apply");
  button.addEventListener("click", () => {
    if (token.actor.isOwner) token.actor.damageCalc(damage);
  });
  await click(button);
}

/** The link that a status is expected to turn into. */
export function statusLink(id, name) {
  return `@UUID[Compendium.world.status-items.Item.${id}]{${name}}`;
}

class HooksMock {
  #nextId = 1;
  #handlers = [];

  on(name, fn, { once = false } = {}) {
    const id = this.#nextId++;
    this.#handlers.push({ id, name, fn, once });
    return id;
  }

  once(name, fn) {
    return this.on(name, fn, { once: true });
  }

  off(name, id) {
    this.#handlers = this.#handlers.filter((h) => h.id !== id);
  }

  callAll(name, ...args) {
    for (const handler of this.#handlers.filter((h) => h.name === name)) {
      if (handler.once) this.off(name, handler.id);
      handler.fn(...args);
    }
  }
}

class SettingsMock {
  configs = new Map();
  menus = new Map();
  #values = new Map();

  register(scope, key, config) {
    this.configs.set(`${scope}.${key}`, config);
  }

  registerMenu(scope, key, config) {
    this.menus.set(`${scope}.${key}`, config);
  }

  get(scope, key) {
    const id = `${scope}.${key}`;
    if (!this.configs.has(id)) throw new Error(`${id} is not registered`);
    return this.#values.get(id) ?? this.configs.get(id).default;
  }

  set(scope, key, value) {
    this.#values.set(`${scope}.${key}`, value);
  }
}

function merge(target, changes) {
  for (const [key, value] of Object.entries(changes)) {
    if (value && typeof value === "object" && !Array.isArray(value))
      target[key] = merge({ ...target[key] }, value);
    else target[key] = value;
  }
  return target;
}

export class MessageMock {
  static #nextId = 1;

  constructor({ author = game.user, ...source }) {
    this.id = `message-${MessageMock.#nextId++}`;
    this.author = author;
    this._source = { content: "", flags: {}, ...source };
  }

  get content() {
    return this._source.content;
  }

  get speaker() {
    return this._source.speaker;
  }

  get flags() {
    return this._source.flags;
  }

  getFlag(scope, key) {
    return key
      .split(".")
      .reduce((value, part) => value?.[part], this._source.flags[scope]);
  }

  async setFlag(scope, key, value) {
    this.updateSource({ flags: { [scope]: { [key]: value } } });
  }

  async unsetFlag(scope, key) {
    delete this._source.flags[scope][key];
  }

  updateSource(changes) {
    merge(this._source, changes);
  }

  canUserModify(user) {
    return user.isGM || user === this.author;
  }
}

/**
 * Creates a chat message the way Foundry does, running the pre-create hook on
 * it first.
 */
export function createMessage(source, userId = game.user.id) {
  const message = new MessageMock(source);
  game.messages.set(message.id, message);
  Hooks.callAll("preCreateChatMessage", message, source, {}, userId);
  Hooks.callAll("createChatMessage", message, {}, userId);
  return message;
}

/** Adds an actor to the world. */
export function addActor({
  id = "attacker",
  items = [],
  isOwner = true,
  isNpc = false,
  disposition = DISPOSITIONS.FRIENDLY,
  save = 10,
  hasToken = true,
} = {}) {
  const token = { id, name: id, document: { id, disposition } };
  const actor = {
    id,
    name: id,
    uuid: `Actor.${id}`,
    items,
    system: { save },
    effects: [],
    isOwner,
    is_npc: () => isNpc,
    getActiveTokens: () => (hasToken ? [token] : []),
    prototypeToken: { disposition },
    scannedTokenIds: [],
    async beginScanFlow(token) {
      this.scannedTokenIds.push(token.id);
    },
  };
  game.actors.set(id, actor);
  return actor;
}

let nextEffectId = 1;

/** Lancer's method for applying damage, without armor. */
class TargetActorMock {
  async damageCalc(damage) {
    for (const { type, val } of damage)
      if (type === "Heat" && this.system.heat)
        this.system.heat.value += this.heatTaken(+val);
      else this.system.hp.value -= +val;
  }
}

/** Like Foundry's collections, this iterates over values instead of entries. */
class CollectionMock extends Map {
  [Symbol.iterator]() {
    return this.values();
  }

  filter(fn) {
    return [...this].filter(fn);
  }

  some(fn) {
    return [...this].some(fn);
  }
}

const GRID_SIZE = 100;
const range = (start, count) =>
  Array.from({ length: count }, (_, index) => start + index);

/** A square grid where diagonals count as one space. */
const grid = {
  isGridless: false,
  getOffset: ({ x, y }) => ({
    i: Math.floor(y / GRID_SIZE),
    j: Math.floor(x / GRID_SIZE),
  }),
  getTopLeftPoint: ({ i, j }) => ({ x: j * GRID_SIZE, y: i * GRID_SIZE }),
  getCenterPoint: ({ i, j }) => ({
    x: (j + 0.5) * GRID_SIZE,
    y: (i + 0.5) * GRID_SIZE,
  }),
  getVertices: ({ i, j }) =>
    [
      [j, i],
      [j + 1, i],
      [j + 1, i + 1],
      [j, i + 1],
    ].map(([x, y]) => ({ x: x * GRID_SIZE, y: y * GRID_SIZE })),
  getAdjacentOffsets: ({ i, j }) =>
    range(i - 1, 3)
      .flatMap((row) =>
        range(j - 1, 3).map((column) => ({ i: row, j: column })),
      )
      .filter((offset) => offset.i !== i || offset.j !== j),
  getDirectPath: ([a, b]) => {
    const steps = Math.max(Math.abs(a.i - b.i), Math.abs(a.j - b.j));
    return range(0, steps + 1).map((step) => ({
      i: Math.round(a.i + ((b.i - a.i) * step) / (steps || 1)),
      j: Math.round(a.j + ((b.j - a.j) * step) / (steps || 1)),
    }));
  },
  measurePath: ([a, b]) => ({
    spaces: Math.max(Math.abs(a.i - b.i), Math.abs(a.j - b.j)),
  }),
};

/** The scene that is shown. Its tokens are the ones on the canvas. */
const scene = {
  id: "scene",
  grid,
  dimensions: { sceneRect: { x: 0, y: 0, width: 2000, height: 1000 } },
  regions: new CollectionMock(),
  async createEmbeddedDocuments(type, data) {
    if (type !== "Region") throw new Error("Not simulated");
    if (!game.user.isGM) throw new Error("User lacks permission");
    const created = data.map(createRegion);
    for (const region of created) this.regions.set(region.id, region);
    return created;
  },
  get tokens() {
    return new CollectionMock(
      [...canvas.tokens.values()].map(({ id, document }) => [id, document]),
    );
  },
};

let nextRegionId = 1;

/** Simulates a scene region that is made of whole spaces. */
function createRegion({ shapes, flags, ...data }) {
  const id = `region-${nextRegionId++}`;
  return {
    ...data,
    id,
    uuid: `Scene.scene.Region.${id}`,
    spaces: shapes.map(({ points: [x, y] }) => grid.getOffset({ x, y })),
    getFlag: (scope, key) => flags[scope]?.[key],
    async setFlag(scope, key, value) {
      flags[scope] = { ...flags[scope], [key]: value };
    },
    async delete() {
      if (!game.user.isGM) throw new Error("User lacks permission");
      scene.regions.delete(id);
      Hooks.callAll("deleteRegion", this, {}, game.user.id);
    },
  };
}

/** The spaces of every region on the scene, as positions and rows. */
export const regionPlaces = () =>
  [...scene.regions].map(({ spaces }) => spaces.map(({ i, j }) => [j, i]));

/**
 * Adds an NPC token to the current scene, targeted by the current user. If it
 * has heat, `heatTaken` says how much of some heat it takes. `position` and `row` are
 * the first space that the token occupies.
 */
export function addTarget({
  id,
  disposition = DISPOSITIONS.HOSTILE,
  isNpc = true,
  isOwner = false,
  statuses = [],
  heat,
  heatTaken = (amount) => amount,
  type = isNpc ? "npc" : "mech",
  deployableType,
  position = 0,
  row = 0,
  elevation = 0,
  size = 1,
  actorSize = size,
  speed = 4,
  visible = true,
  hidden = false,
}) {
  let token;
  const effects = new CollectionMock();
  const checkPermission = () => {
    if (!isOwner && !game.user.isGM)
      throw new Error("User lacks permission to update the actor");
  };
  const addEffect = ({ flags = {}, ...data }) => {
    const effect = {
      ...data,
      id: `effect-${nextEffectId++}`,
      statuses: new Set(data.statuses),
      getFlag: (scope, key) => flags[scope]?.[key],
      async setFlag(scope, key, value) {
        checkPermission();
        flags[scope] = { ...flags[scope], [key]: value };
      },
      async delete() {
        checkPermission();
        effects.delete(this.id);
        Hooks.callAll("deleteActiveEffect", this, {}, game.user.id);
      },
    };
    effects.set(effect.id, effect);
    // The token doesn't have its actor yet while it is being created
    if (token) {
      effect.parent = token.actor;
      Hooks.callAll("createActiveEffect", effect, {}, game.user.id);
    }
    return effect;
  };
  const addStatus = (id) => addEffect({ name: id, statuses: [id] });
  statuses.forEach(addStatus);

  token = {
    id,
    name: id,
    center: { x: 100, y: 200 },
    visible,
    document: {
      id,
      name: id,
      uuid: `Scene.scene.Token.${id}`,
      disposition,
      get position() {
        return this.x / GRID_SIZE;
      },
      set position(value) {
        this.x = value * GRID_SIZE;
      },
      x: position * GRID_SIZE,
      y: row * GRID_SIZE,
      width: size,
      height: size,
      elevation,
      isOwner,
      hidden,
      parent: scene,
      actorLink: true,
      flags: {},
      getFlag(scope, key) {
        return this.flags[scope]?.[key];
      },
      async unsetFlag(scope, key) {
        checkPermission();
        delete this.flags[scope][key];
      },
      // Only GMs can hide tokens
      async update({ hidden: isHidden, ...flags }) {
        if (!game.user.isGM) throw new Error("User lacks permission");
        this.hidden = isHidden;
        for (const [path, value] of Object.entries(flags)) {
          const [, scope, key] = path.split(".");
          this.flags[scope] = { ...this.flags[scope], [key]: value };
        }
      },
      getSnappedPosition: ({ x, y }) => ({ x, y }),
      getOccupiedGridSpaceOffsets({ x = this.x, y = this.y } = {}) {
        const { i, j } = grid.getOffset({ x, y });
        return range(i, size).flatMap((rowIndex) =>
          range(j, size).map((column) => ({ i: rowIndex, j: column })),
        );
      },
      testInsideRegion(region, position = this) {
        const covered = new Set(region.spaces.map(({ i, j }) => `${i}.${j}`));
        return this.getOccupiedGridSpaceOffsets(position).some(({ i, j }) =>
          covered.has(`${i}.${j}`),
        );
      },
      // Only says when it enters. Walking passes through the spaces in between.
      segmentizeRegionMovementPath(region, [origin, ...waypoints]) {
        const segments = [];
        let from = origin;
        for (const to of waypoints) {
          const { teleport } = CONFIG.Token.movement.actions[to.action];
          const path = grid
            .getDirectPath([grid.getOffset(from), grid.getOffset(to)])
            .map((space) => grid.getTopLeftPoint(space));
          const steps = teleport ? [from, to] : path;
          for (const [index, step] of steps.entries())
            if (
              index > 0 &&
              this.testInsideRegion(region, step) &&
              !this.testInsideRegion(region, steps[index - 1])
            )
              segments.push({ type: CONST.REGION_MOVEMENT_SEGMENTS.ENTER });
          from = to;
        }
        return segments;
      },
      computeRange(other) {
        return Math.min(
          ...this.getOccupiedGridSpaceOffsets().flatMap((a) =>
            other
              .getOccupiedGridSpaceOffsets()
              .map((b) => grid.measurePath([a, b]).spaces),
          ),
        );
      },
      async move(waypoints, options) {
        checkPermission();
        const origin = { x: this.x, y: this.y };
        for (const { x, y, elevation: height } of waypoints)
          Object.assign(this, { x, y, elevation: height });
        const passed = { waypoints, spaces: 0 };
        const movement = { method: "api", origin, passed };
        Hooks.callAll("moveToken", this, movement, options, game.user);
        return true;
      },
    },
    actor: Object.assign(new TargetActorMock(), {
      id,
      name: id,
      type,
      system: {
        size: actorSize,
        speed,
        heat,
        type: deployableType,
        hp: { value: 10 },
        overshield: { value: 0 },
      },
      heatTaken,
      uuid: `Scene.scene.Token.${id}.Actor.${id}`,
      is_npc: () => isNpc,
      isOwner,
      effects,
      getActiveTokens: () => (canvas.tokens.has(id) ? [token] : []),
      async createEmbeddedDocuments(type, data) {
        checkPermission();
        return data.map(addEffect);
      },
      // Returns the effect if it is new, like Foundry does
      async toggleStatusEffect(statusId, { active }) {
        checkPermission();
        if (!active) throw new Error("Not simulated");
        return this.statuses.has(statusId) || addStatus(statusId);
      },
    }),
  };
  Object.defineProperty(token.actor, "statuses", {
    get: () => new Set([...effects.values()].flatMap((e) => [...e.statuses])),
  });
  if (!game.actors.has(id)) game.actors.set(id, token.actor);
  token.document.actor = token.actor;
  token.document.object = token;
  canvas.tokens.set(id, token);
  game.user.targets.add(token);
  return token;
}

/**
 * Connects a GM. Queries to them run as if on their own client, where they are
 * the current user.
 */
export function connectGM() {
  const gm = {
    id: "gm",
    isGM: true,
    get isSelf() {
      return game.user === gm;
    },
    targets: new Set(),
    async query(name, data) {
      const user = game.user;
      game.user = gm;
      try {
        return await CONFIG.queries[name](data);
      } finally {
        game.user = user;
      }
    },
  };
  game.users.activeGM = gm;
  return gm;
}

/**
 * Starts a combat between tokens. Like in Lancer, turns have no fixed order and
 * nobody is active in between. Updates run on the current user's client first,
 * and then on the GM's.
 */
export function startCombat(...tokens) {
  const combatants = new Map(
    tokens.map(({ id, actor, document }) => [
      id,
      { id, actor, token: document },
    ]),
  );
  const turns = [...combatants.values()];
  const combat = {
    id: "combat",
    started: true,
    round: 1,
    turn: null,
    combatants,
    get combatant() {
      return turns[this.turn];
    },
    async update(changes, options = {}) {
      Hooks.callAll("preUpdateCombat", this, changes, options, game.user.id);
      Object.assign(this, changes);
      const user = game.user;
      game.user = game.users.activeGM ?? user;
      Hooks.callAll("updateCombat", this, changes, options, user.id);
      await new Promise((resolve) => setImmediate(resolve));
      game.user = user;
    },
    activate(token) {
      const turn = turns.findIndex((c) => c.id === token.id);
      return this.update({ turn }, { direction: 1 });
    },
    nextTurn() {
      return this.update({ turn: null }, { direction: 0 });
    },
    previousTurn() {
      return this.update({ turn: null }, { direction: -1 });
    },
    nextRound() {
      const changes = { round: this.round + 1 };
      // Foundry leaves out values that don't change
      if (this.turn !== null) changes.turn = null;
      return this.update(changes, { direction: 1 });
    },
  };
  game.combats.push(combat);
  return combat;
}

/** Replaces the Foundry globals with fresh mocks. */
export function setupFoundry({ statuses = STATUSES } = {}) {
  scene.regions.clear();
  const { document } = new JSDOM('<canvas id="board"></canvas>').window;

  const index = new Map(statuses.map((s) => [s._id, s]));
  index.find = (fn) => statuses.find(fn);

  const user = { id: "user", isGM: false, targets: new Set() };
  const notifications = [];
  const notify = (type) => (text) => notifications.push({ type, text });

  Object.assign(globalThis, {
    document,
    Hooks: new HooksMock(),
    CONFIG: {
      RegionBehavior: { dataModels: { modifyMovementCost: class {} } },
      queries: {},
      specialStatusEffects: { DEFEATED: "downandout" },
      Token: {
        movement: {
          actions: {
            walk: {},
            blink: { teleport: true },
            teleport: { teleport: true },
            forced: { teleport: true },
            displace: { teleport: true },
          },
        },
      },
    },
    // Tests set the totals of the next rolls
    Roll: class {
      constructor(formula) {
        this.formula = formula;
      }

      async evaluate() {
        this.total = game.rollTotals.shift();
        return this;
      }

      async toMessage({ flavor }) {
        createMessage({ flavor, content: `${this.formula}: ${this.total}` });
      }
    },
    ChatMessage: {
      create: async (source) => createMessage(source),
      getWhisperRecipients: () => [{ id: "gm" }],
      getSpeaker: ({ token }) => ({ actor: token.actor.id, token: token.id }),
    },
    fromUuid: async (uuid) => fromUuidSync(uuid),
    fromUuidSync: (uuid) =>
      [...canvas.tokens.values()]
        .flatMap(({ document, actor }) => [document, actor])
        .concat([...game.actors.values()], [...scene.regions])
        .find((document) => document.uuid === uuid) ?? null,
    CONST: {
      TOKEN_DISPOSITIONS: DISPOSITIONS,
      REGION_MOVEMENT_SEGMENTS: { EXIT: -1, MOVE: 0, ENTER: 1 },
      REGION_VISIBILITY: { LAYER: 0, GAMEMASTER: 1, ALWAYS: 2 },
    },
    game: {
      system: { id: "lancer" },
      i18n,
      user,
      damageWindows: 0,
      damageCards: [],
      attackRolls: [],
      rollTotals: [],
      placementWindows: [],
      statRolls: [],
      statCards: [],
      settings: new SettingsMock(),
      users: { activeGM: null },
      actors: new Map(),
      messages: new Map(),
      combats: [],
      scenes: [scene],
      journal: [],
      packs: new Map([["world.status-items", { index }]]),
    },
    // Tests set the response to the window by replacing its method
    foundry: {
      applications: {
        api: {
          ApplicationV2: class {},
          DialogV2: { input: async () => null, confirm: async () => null },
        },
      },
    },
    canvas: {
      tokens: Object.defineProperty(new Map(), "placeables", {
        get() {
          return [...this.values()];
        },
      }),
      scene,
      interface: {
        grid: {
          addHighlightLayer() {},
          clearHighlightLayer() {},
          destroyHighlightLayer() {},
          highlightPosition() {},
        },
      },
      canvasCoordinatesFromClient: (point) => point,
      pings: [],
      animatePan() {},
      ping(point) {
        this.pings.push(point);
      },
    },
    ui: {
      chat: {
        updated: [],
        async updateMessage(message) {
          this.updated.push(message.id);
        },
      },
      notifications: {
        list: notifications,
        info: notify("info"),
        warn: notify("warn"),
        error: notify("error"),
      },
    },
  });
  registerSettings();
  registerSceneLimitSettings();
  initChatCardHooks();
}
