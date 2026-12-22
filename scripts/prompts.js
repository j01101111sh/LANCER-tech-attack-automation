import { createButton, runButton } from "./chat-cards.js";
import { localize } from "./i18n.js";
import { MODULE_ID } from "./settings.js";

/**
 * Chat cards of this module that ask someone a question. The flags on them are:
 *
 * - `prompt`: The `kind` of question, its `texts` and the `data` for its answers.
 * - `promptAnswer`: The ID of the answer that was chosen.
 */

/** What each kind of question does, by kind. */
const kinds = new Map();

/**
 * Adds a kind of question.
 * @param {string} kind
 * @param {object} options
 * @param {Function} options.canAnswer - Whether the current user may answer, from the
 * question's data. They also have to be the message's author or a GM, because the
 * answer is saved on it.
 * @param {Function} options.getTitle - Returns the translated start of notifications.
 * @param {Function} options.getAnswers - Returns the answers to show, from the
 * question's data. Each has an `id`, an `icon`, a `label`, the text `done` to show
 * once it was chosen, and optionally what it does as `run`. If that returns warnings
 * for the user, the question stays open.
 */
export function registerPrompt(kind, options) {
  kinds.set(kind, options);
}

/**
 * Asks a question in chat.
 * @param {string} kind - A kind from `registerPrompt`.
 * @param {object} options
 * @param {TokenDocument} options.token - The token that the question is about.
 * @param {Text[]} options.texts - The paragraphs of the question.
 * @param {object} options.data - Data for the answers, saved on the message.
 * @param {boolean} [options.onlyGM] - Whether only GMs can see the question.
 * @param {object} [options.flags] - More flags of this module for the message.
 */
export async function postPrompt(
  kind,
  { token, texts, data, onlyGM = false, flags = {} },
) {
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ token }),
    content: texts.map((text) => createText(text).outerHTML).join(""),
    whisper: onlyGM
      ? ChatMessage.getWhisperRecipients("GM").map(({ id }) => id)
      : [],
    flags: { [MODULE_ID]: { ...flags, prompt: { kind, texts, data } } },
  });
}

function createText({ key, data }) {
  const paragraph = document.createElement("p");
  paragraph.textContent = localize(key, data);
  return paragraph;
}

async function answer(message, { id, run }) {
  if (message.getFlag(MODULE_ID, "promptAnswer")) return [];
  const warnings = (await run?.()) ?? [];
  if (warnings.length > 0) return warnings;
  // This renders the message again without the buttons
  await message.setFlag(MODULE_ID, "promptAnswer", id);
  return [];
}

function addPrompt(message, html) {
  const prompt = message.getFlag(MODULE_ID, "prompt");
  const content = html.querySelector(".message-content");
  if (!prompt || !content) return;

  // The saved text is in the language of whoever created the message
  content.replaceChildren(...prompt.texts.map(createText));
  const { canAnswer, getAnswers, getTitle } = kinds.get(prompt.kind);
  const answers = getAnswers(prompt.data);
  const chosen = message.getFlag(MODULE_ID, "promptAnswer");
  if (chosen) {
    const note = document.createElement("p");
    note.className = "prompt-answer";
    note.innerHTML = '<i class="fas fa-check"></i> ';
    note.append(answers.find(({ id }) => id === chosen)?.done ?? "");
    content.append(note);
    return;
  }

  if (!message.canUserModify(game.user, "update") || !canAnswer(prompt.data))
    return;
  const container = document.createElement("div");
  container.className = "lancer prompt-container";
  for (const entry of answers) {
    const { id, icon, label } = entry;
    container.append(
      createButton(`prompt-${id}-btn`, icon, label, (event) =>
        runButton(event, getTitle(prompt.data), () => answer(message, entry)),
      ),
    );
  }
  content.append(container);
}

export function initPromptHooks() {
  Hooks.on("renderChatMessageHTML", addPrompt);
}
