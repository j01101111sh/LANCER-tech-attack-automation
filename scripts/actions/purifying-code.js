import { rollDamage } from "../damage-rolls.js";
import { localize } from "../i18n.js";
import { getMarkData, getMarkTitle } from "../marks.js";
import { postPrompt, registerPrompt } from "../prompts.js";
import { isAutomationEnabled } from "../settings.js";
import { onExpiry } from "../status-expiry.js";
import { findAdjacentCharacters } from "../tokens.js";

const PROMPT = "purifyingCode";

/**
 * The options of Purifying Code, by their key in `INVADES`. `needsAdjacent` says if
 * the target takes the damage when something is adjacent to it, or when nothing is.
 */
const OPTIONS = {
  flawPlus: { needsAdjacent: false, rule: "purifyingCode.plusRule" },
  flawMinus: { needsAdjacent: true, rule: "purifyingCode.minusRule" },
};

/** Describes who is adjacent to a token, and whether that is anyone. */
function checkAdjacent(token) {
  try {
    const characters = findAdjacentCharacters(token);
    if (characters.length === 0)
      return { hasAdjacent: false, text: { key: "purifyingCode.nobody" } };
    const names = characters.map(({ name }) => name).join(", ");
    return {
      hasAdjacent: true,
      text: { key: "purifyingCode.adjacent", data: { names } },
    };
  } catch (error) {
    // Lancer can only measure this on the scene that is shown
    console.warn(
      "Lancer Tech Attack Automation | Can't find who is near:",
      error,
    );
    return { hasAdjacent: null, text: { key: "purifyingCode.unknown" } };
  }
}

/**
 * Asks the GM if the effect that just ended deals its damage. The module can only
 * find characters, and not terrain, so this can't be decided without them.
 */
async function askForDamage(effect, token) {
  const { key, attackerUuid } = getMarkData(effect) ?? {};
  if (!OPTIONS[key] || !isAutomationEnabled(key)) return;

  const { needsAdjacent, rule } = OPTIONS[key];
  const { hasAdjacent, text } = checkAdjacent(token);
  await postPrompt(PROMPT, {
    token,
    texts: [{ key: rule, data: { name: token.name } }, text],
    data: {
      key,
      attackerUuid,
      tokenUuid: token.uuid,
      suggestion:
        hasAdjacent === null
          ? null
          : hasAdjacent === needsAdjacent
            ? "roll"
            : "skip",
    },
    onlyGM: true,
  });
}

async function rollCatalyst({ key, tokenUuid, attackerUuid }) {
  const token = await fromUuid(tokenUuid);
  if (!token?.object) return [{ key: "notifications.targetNotOnScene" }];
  const attacker = await fromUuid(attackerUuid);
  await rollDamage(attacker ?? token.actor, {
    title: localize("damage.title", { name: getMarkTitle(key) }),
    ap: true,
    hit_results: [{ target: token.object, total: "10", hit: true }],
    damage: [{ type: "Explosive", val: "1d6+2" }],
  });
  return [];
}

function getAnswers(data) {
  const label = (id, key) =>
    data.suggestion === id
      ? localize("purifyingCode.suggested", { answer: localize(key) })
      : localize(key);
  return [
    {
      id: "roll",
      icon: "fa-dice-d20",
      label: label("roll", "purifyingCode.roll"),
      done: localize("purifyingCode.rolled"),
      run: () => rollCatalyst(data),
    },
    {
      id: "skip",
      icon: "fa-xmark",
      label: label("skip", "purifyingCode.skip"),
      done: localize("purifyingCode.skipped"),
    },
  ];
}

export function initPurifyingCodeHooks() {
  registerPrompt(PROMPT, {
    canAnswer: () => game.user.isGM,
    getTitle: ({ key }) => getMarkTitle(key),
    getAnswers,
  });
  onExpiry(askForDamage);
}
