import { localize } from "./i18n.js";

/** Whether an actor is a character. Of all deployables, only drones are. */
export function isCharacter(actor) {
  return actor.type !== "deployable" || actor.system.type === "Drone";
}

/**
 * Finds the other characters adjacent to a token. Characters that are hidden or
 * defeated don't count. This can only be measured on the scene that is shown, and
 * throws an error for tokens on other scenes.
 * @param {TokenDocument} token
 * @returns {TokenDocument[]}
 */
export function findAdjacentCharacters(token) {
  return token.parent.tokens.filter(
    (other) =>
      other !== token &&
      other.actor &&
      !other.hidden &&
      isCharacter(other.actor) &&
      !other.actor.statuses.has(CONFIG.specialStatusEffects.DEFEATED) &&
      token.computeRange(other) <= 1,
  );
}

/**
 * Whether two token dispositions are hostile to each other. Neutral and secret
 * tokens aren't hostile to anyone.
 */
export function areHostile(dispositionA, dispositionB) {
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  return (
    (dispositionA === FRIENDLY && dispositionB === HOSTILE) ||
    (dispositionA === HOSTILE && dispositionB === FRIENDLY)
  );
}

/**
 * Finds the attacker's disposition from its token on the scene, falling back to
 * the actor's default for when it has none.
 */
export function getAttackerDisposition(actor) {
  const token = actor.token ?? actor.getActiveTokens()[0]?.document;
  return (token ?? actor.prototypeToken).disposition;
}

/** Finds an actor's token on the scene that is shown. */
export function getActiveToken(actor) {
  return actor.token?.object ?? actor.getActiveTokens()[0];
}

/** Lists every actor in the world, including those of unlinked tokens. */
export function getAllActors() {
  const unlinked = game.scenes
    .map((scene) => scene.tokens.filter((t) => !t.actorLink && t.actor))
    .flat()
    .map((token) => token.actor);
  return [...game.actors.values(), ...unlinked];
}

/**
 * Finds the tokens near some targets, closest first. The targets themselves are
 * included, with a range of 0. Tokens that the user can't see aren't.
 * @param {TokenDocument[]} targets - Tokens on the scene that is shown.
 * @param {number} maxRange - How far away tokens can be, in spaces.
 * @returns {{token: Token, range: number, isTarget: boolean}[]}
 */
export function findNearbyTokens(targets, maxRange) {
  return canvas.tokens.placeables
    .filter((token) => token.actor && token.visible)
    .map((token) => {
      const isTarget = targets.includes(token.document);
      // Lancer measures this between the closest spaces that the tokens occupy
      const range = isTarget
        ? 0
        : Math.min(...targets.map((t) => t.computeRange(token.document)));
      return { token, range, isTarget };
    })
    .filter(({ range }) => range <= maxRange)
    .sort((a, b) => a.range - b.range);
}

function describeRange({ range, isTarget }) {
  if (isTarget) return localize("tokenList.target");
  if (range <= 1) return localize("tokenList.adjacent");
  return localize("tokenList.spacesAway", { count: Math.ceil(range) });
}

/** Creates the text above a list and an entry of the list. */
function createIntro(hint) {
  const intro = document.createElement("p");
  intro.textContent = hint;
  return intro;
}

function createEntry({ type, name, value, checked, text }) {
  const label = document.createElement("label");
  label.className = "checkbox";
  label.style.display = "block";
  const input = document.createElement("input");
  input.type = type;
  input.name = name;
  if (value) input.setAttribute("value", value);
  // This is the attribute because Foundry may copy the HTML of the list
  input.toggleAttribute("checked", checked);
  label.append(input, ` ${text}`);
  return label;
}

/**
 * Asks the user to choose one token from a list. The first one starts selected.
 * @param {Token[]} tokens
 * @param {object} options - The same as for `pickTokens`.
 * @returns {Promise<Token|null>} Null if the user closes the window.
 */
export async function pickToken(tokens, { title, hint, ok }) {
  const content = document.createElement("div");
  content.append(
    createIntro(hint),
    ...tokens.map(({ id, name }, index) =>
      createEntry({
        type: "radio",
        name: "token",
        value: id,
        checked: index === 0,
        text: name,
      }),
    ),
  );
  const picked = await foundry.applications.api.DialogV2.input({
    window: { title },
    content,
    ok,
    rejectClose: false,
  });
  return tokens.find(({ id }) => id === picked?.token) ?? null;
}

/**
 * Asks the user to choose from a list of nearby tokens.
 * @param {object[]} nearby - The result of `findNearbyTokens`.
 * @param {object} options
 * @param {string} options.title - The title of the window.
 * @param {string} options.hint - The text above the list.
 * @param {object} options.ok - The label and icon of the button.
 * @param {Function} options.isPreselected - Says if an entry starts selected.
 * @returns {Promise<Token[]|null>} Null if the user closes the window.
 */
export async function pickTokens(nearby, { title, hint, ok, isPreselected }) {
  const content = document.createElement("div");
  content.append(
    createIntro(hint),
    ...nearby.map((entry) =>
      createEntry({
        type: "checkbox",
        name: entry.token.id,
        checked: isPreselected(entry),
        text: localize("tokenList.entry", {
          name: entry.token.name,
          range: describeRange(entry),
        }),
      }),
    ),
  );

  const picked = await foundry.applications.api.DialogV2.input({
    window: { title },
    content,
    ok,
    rejectClose: false,
  });
  if (!picked) return null;
  return nearby.map(({ token }) => token).filter((token) => picked[token.id]);
}
