import {
  createButton,
  createSection,
  getCardActor,
  refreshCard,
  runButton,
} from "./chat-cards.js";
import { localize } from "./i18n.js";
import { getEndCheck, getMarkData, getMarkTitle } from "./marks.js";
import { MODULE_ID } from "./settings.js";
import { getStatName, rollStat } from "./stat-rolls.js";

/** Lancer's checks succeed with this total. */
const CHECK_TARGET = 10;

/** Finds the total that ends a mark. Saves are against the attacker's save target. */
function getTarget(message, key) {
  if (!getEndCheck(key).isSave) return CHECK_TARGET;
  return getCardActor(message)?.system.save ?? CHECK_TARGET;
}

/** Rolls the check or save that ends a mark, and removes the mark if it succeeds. */
async function rollEndCheck(message, token, effectId, key) {
  const { stat, isSave } = getEndCheck(key);
  const getMark = () => token.actor.effects.get(effectId);
  if (!getMark()) return [{ key: "endChecks.alreadyEnded" }];

  const title = getMarkTitle(key);
  const total = await rollStat(token.actor, { title, stat, isSave });
  // It may have been removed while the window was open
  if (total !== null && total >= getTarget(message, key))
    await getMark()?.delete();
  return [];
}

/** Shows if a target is still marked, with a button for whoever owns it. */
function createRow(message, { uuid, effectIds: [effectId] }, key) {
  const token = fromUuidSync(uuid);
  if (!token?.actor) return null;

  const row = document.createElement("div");
  row.className = "end-check-row";
  const isActive = token.actor.effects.has(effectId);
  row.append(
    localize(isActive ? "endChecks.active" : "endChecks.ended", {
      name: token.name,
    }),
  );
  if (isActive && token.actor.isOwner) {
    const { stat, action } = getEndCheck(key);
    row.append(
      createButton(
        "end-check-btn",
        "fa-dice-d20",
        localize(action, {
          stat: getStatName(stat),
          target: getTarget(message, key),
        }),
        (event) =>
          runButton(event, getMarkTitle(key), () =>
            rollEndCheck(message, token, effectId, key),
          ),
      ),
    );
  }
  return row;
}

/** Adds the checks that end an invade's marks to the card of the attack. */
function addEndChecks(message, html) {
  const key = message.getFlag(MODULE_ID, "statusEffect");
  const applied = message.getFlag(MODULE_ID, "appliedEffects");
  if (!applied || !getEndCheck(key)) return;

  const section = createSection("end-checks-container");
  section.append(
    ...applied
      .map((entry) => createRow(message, entry, key))
      .filter((row) => row),
  );
  html.querySelector(".message-content")?.append(section);
}

export function initEndCheckHooks() {
  Hooks.on("renderChatMessageHTML", addEndChecks);
  // Marks can also be removed by hand, so the card can't rely on its own buttons
  Hooks.on("deleteActiveEffect", async (effect) => {
    const { key, messageId } = getMarkData(effect) ?? {};
    if (getEndCheck(key)) await refreshCard(messageId);
  });
}
