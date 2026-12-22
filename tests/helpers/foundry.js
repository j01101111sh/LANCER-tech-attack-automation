import { JSDOM } from "jsdom";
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
];

/**
 * Lancer's damage roll, reduced to opening the damage window and printing a card
 * with the rolled damage. Windows are counted in `game.damageWindows`, and cards
 * are added to `game.damageCards`.
 */
function createDamageRollFlow(flowSteps) {
  flowSteps.set("showDamageHUD", async () => {
    game.damageWindows += 1;
    return true;
  });
  flowSteps.set("printDamageCard", async ({ actor, data }) => {
    game.damageCards.push({
      actorId: actor.id,
      title: data.title,
      damage: data.damage_hud_data.base.total.damage,
      targetIds: data.hit_results.map((result) => result.target.id),
    });
    return true;
  });

  return class DamageRollFlow {
    static steps = ["showDamageHUD", "printDamageCard"];

    constructor(actor, data) {
      this.state = { actor, item: null, data: { bonus_damage: [], ...data } };
    }

    async begin() {
      for (const step of this.constructor.steps)
        if (!(await flowSteps.get(step)(this.state))) return false;
      return true;
    }
  };
}

/**
 * Runs Lancer's tech attack flow with this module's steps in it, and returns
 * the chat message it prints. Lancer's own steps are reduced to a card with the
 * attack's title and effect.
 */
export async function techAttack({ actor, item = null, data = {} }) {
  const flowSteps = new Map();
  const flow = {
    steps: ["printTechAttackCard"],
    insertStepBefore(key, newKey) {
      this.steps.splice(this.steps.indexOf(key), 0, newKey);
    },
    insertStepAfter(key, newKey) {
      this.steps.splice(this.steps.indexOf(key) + 1, 0, newKey);
    },
  };
  const flows = new Map([
    ["TechAttackFlow", flow],
    ["DamageRollFlow", createDamageRollFlow(flowSteps)],
  ]);
  registerTechAttackSteps(flowSteps, flows);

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
  for (const step of flow.steps) {
    if (!(await flowSteps.get(step)(state))) break;
  }
  return message;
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
  #values = new Map();

  register(scope, key, config) {
    this.configs.set(`${scope}.${key}`, config);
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
  return message;
}

/** Adds an actor to the world. */
export function addActor({
  id = "attacker",
  items = [],
  isOwner = true,
  isNpc = false,
  disposition = DISPOSITIONS.FRIENDLY,
} = {}) {
  const actor = {
    id,
    name: id,
    uuid: `Actor.${id}`,
    items,
    isOwner,
    is_npc: () => isNpc,
    getActiveTokens: () => [],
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

/** Adds an NPC token to the current scene, targeted by the current user. */
export function addTarget({
  id,
  disposition = DISPOSITIONS.HOSTILE,
  isNpc = true,
  isOwner = false,
  statuses = [],
}) {
  // Like Foundry's collections, this iterates over values instead of entries
  const effects = new Map();
  effects[Symbol.iterator] = () => effects.values();
  const checkPermission = () => {
    if (!isOwner && !game.user.isGM)
      throw new Error("User lacks permission to update the actor");
  };
  const addEffect = (status) => {
    const flags = {};
    const effect = {
      id: `effect-${nextEffectId++}`,
      name: status,
      status,
      statuses: new Set([status]),
      getFlag: (scope, key) => flags[`${scope}.${key}`],
      async setFlag(scope, key, value) {
        checkPermission();
        flags[`${scope}.${key}`] = value;
      },
      async delete() {
        checkPermission();
        effects.delete(this.id);
      },
    };
    effects.set(effect.id, effect);
    return effect;
  };
  statuses.forEach(addEffect);

  const token = {
    id,
    name: id,
    center: { x: 100, y: 200 },
    document: { id, name: id, uuid: `Scene.scene.Token.${id}`, disposition },
    actor: {
      name: id,
      uuid: `Scene.scene.Token.${id}.Actor.${id}`,
      is_npc: () => isNpc,
      isOwner,
      effects,
      get statuses() {
        return new Set([...effects.values()].map((e) => e.status));
      },
      // Returns the effect if it is new, like Foundry does
      async toggleStatusEffect(statusId, { active }) {
        checkPermission();
        if (!active) throw new Error("Not simulated");
        return this.statuses.has(statusId) || addEffect(statusId);
      },
    },
  };
  token.document.actor = token.actor;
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
    tokens.map(({ id, actor }) => [id, { id, actor }]),
  );
  const turns = [...combatants.values()];
  const combat = {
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
  const { document } = new JSDOM().window;

  const index = new Map(statuses.map((s) => [s._id, s]));
  index.find = (fn) => statuses.find(fn);

  const user = { id: "user", isGM: false, targets: new Set() };
  const notifications = [];
  const notify = (type) => (text) => notifications.push({ type, text });

  Object.assign(globalThis, {
    document,
    Hooks: new HooksMock(),
    CONFIG: { queries: {} },
    fromUuid: async (uuid) =>
      [...canvas.tokens.values()].find((t) => t.document.uuid === uuid)
        ?.document ?? null,
    CONST: { TOKEN_DISPOSITIONS: DISPOSITIONS },
    game: {
      system: { id: "lancer" },
      user,
      damageWindows: 0,
      damageCards: [],
      settings: new SettingsMock(),
      users: { activeGM: null },
      actors: new Map(),
      messages: new Map(),
      combats: [],
      journal: [],
      packs: new Map([["world.status-items", { index }]]),
    },
    canvas: {
      tokens: new Map(),
      pings: [],
      animatePan() {},
      ping(point) {
        this.pings.push(point);
      },
    },
    ui: {
      notifications: {
        list: notifications,
        warn: notify("warn"),
        error: notify("error"),
      },
    },
  });
  registerSettings();
}
