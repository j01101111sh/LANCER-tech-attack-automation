import { rollDamage } from "../damage-rolls.js";
import { localize } from "../i18n.js";
import {
  findMark,
  getMarkData,
  getMarkTitle,
  updateMarkData,
} from "../marks.js";
import { countVoluntarySpaces } from "../movement.js";
import { postPrompt, registerPrompt } from "../prompts.js";
import { isAutomationEnabled } from "../settings.js";

const PROMPT = "movementDamage";
const DAMAGE_PER_SPACE = 2;
const MAX_DAMAGE = 6;

/**
 * The invades that hurt their target for moving, by their key in `INVADES`, with the
 * type of damage and the texts for it.
 */
const PENALTIES = {
  banish: {
    type: "Heat",
    question: "movementDamage.heatQuestion",
    roll: "movementDamage.rollHeat",
    rolled: "movementDamage.rolledHeat",
  },
  moltenPuncture: {
    type: "Burn",
    question: "movementDamage.burnQuestion",
    roll: "movementDamage.rollBurn",
    rolled: "movementDamage.rolledBurn",
  },
};

/** How much more damage a mark can still deal. */
function getRemaining(actor, key) {
  const mark = findMark(actor, key);
  // It may have ended after the character moved. What was offered still counts.
  return mark ? MAX_DAMAGE - (getMarkData(mark).dealt ?? 0) : MAX_DAMAGE;
}

/** Asks if a marked character moved voluntarily, in which case it takes damage. */
async function offerDamage(token, movement, operation) {
  const spaces = countVoluntarySpaces(movement, operation);
  if (spaces === 0 || !token.actor) return;

  for (const key of Object.keys(PENALTIES)) {
    if (!isAutomationEnabled(key) || !findMark(token.actor, key)) continue;
    const amount = Math.min(
      spaces * DAMAGE_PER_SPACE,
      getRemaining(token.actor, key),
    );
    if (amount <= 0) continue;
    await postPrompt(PROMPT, {
      token,
      texts: [
        {
          key: PENALTIES[key].question,
          data: { name: token.name, spaces, amount, max: MAX_DAMAGE },
        },
      ],
      data: { key, tokenUuid: token.uuid, amount },
    });
  }
}

/** Prints Lancer's damage card, and saves how much of the maximum is used up. */
async function rollMovementDamage(token, key, amount) {
  await rollDamage(token.actor, {
    title: localize("damage.title", { name: getMarkTitle(key) }),
    hit_results: [{ target: token.object, total: "10", hit: true }],
    damage: [{ type: PENALTIES[key].type, val: `${amount}` }],
  });
  const mark = findMark(token.actor, key);
  if (mark)
    await updateMarkData(mark, {
      dealt: MAX_DAMAGE - getRemaining(token.actor, key) + amount,
    });
}

function getAnswers({ key, tokenUuid, amount: offered }) {
  const { roll, rolled } = PENALTIES[key];
  const token = fromUuidSync(tokenUuid);
  // The character may have taken damage for another move since
  const getAmount = () => Math.min(offered, getRemaining(token.actor, key));
  return [
    {
      id: "roll",
      icon: "fa-dice-d20",
      label: localize(roll, { amount: token?.actor ? getAmount() : offered }),
      done: localize(rolled),
      run: async () => {
        if (!token?.object) return [{ key: "notifications.targetNotOnScene" }];
        const amount = getAmount();
        if (amount <= 0) return [{ key: "movementDamage.maximum" }];
        await rollMovementDamage(token, key, amount);
        return [];
      },
    },
    {
      id: "skip",
      icon: "fa-xmark",
      label: localize("movementDamage.skip"),
      done: localize("movementDamage.skipped"),
    },
  ];
}

export function initMovementDamageHooks() {
  registerPrompt(PROMPT, {
    canAnswer: ({ tokenUuid }) => !!fromUuidSync(tokenUuid)?.actor?.isOwner,
    getTitle: ({ key }) => getMarkTitle(key),
    getAnswers,
  });
  // This runs for everyone. Whoever moved the token owns it, so they can answer.
  Hooks.on("moveToken", async (token, movement, operation, user) => {
    if (user.id !== game.user.id) return;
    try {
      await offerDamage(token, movement, operation);
    } catch (error) {
      console.error(
        "Lancer Tech Attack Automation | Movement damage failed:",
        error,
      );
    }
  });
}
