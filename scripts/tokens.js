import { localize } from "./i18n.js";

/** Whether an actor is a character. Of all deployables, only drones are. */
export function isCharacter(actor) {
  return actor.type !== "deployable" || actor.system.type === "Drone";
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
  const intro = document.createElement("p");
  intro.textContent = hint;
  content.append(intro);
  for (const entry of nearby) {
    const { token } = entry;
    const label = document.createElement("label");
    label.className = "checkbox";
    label.style.display = "block";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = token.id;
    // This is the attribute because Foundry may copy the HTML of the list
    input.toggleAttribute("checked", isPreselected(entry));
    const text = localize("tokenList.entry", {
      name: token.name,
      range: describeRange(entry),
    });
    label.append(input, ` ${text}`);
    content.append(label);
  }

  const picked = await foundry.applications.api.DialogV2.input({
    window: { title },
    content,
    ok,
    rejectClose: false,
  });
  if (!picked) return null;
  return nearby.map(({ token }) => token).filter((token) => picked[token.id]);
}
