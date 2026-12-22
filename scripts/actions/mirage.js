import { localize } from "../i18n.js";
import {
  getActiveToken,
  getAttackerDisposition,
  isCharacter,
  pickToken,
} from "../tokens.js";

/**
 * Lets the attacker choose who the target of Mirage treats as Invisible: itself or
 * an allied character on the scene that is shown.
 * @returns {Promise<{data?: object, warnings?: Text[]}>} The data for the mark, or
 * nothing if the user closes the window.
 */
export async function chooseMirageCharacter(message) {
  const attacker = game.actors.get(message.speaker.actor);
  const ownToken = getActiveToken(attacker);
  const disposition = getAttackerDisposition(attacker);
  const allies = canvas.tokens.placeables.filter(
    (token) =>
      token !== ownToken &&
      token.visible &&
      token.actor &&
      isCharacter(token.actor) &&
      token.document.disposition === disposition,
  );
  const tokens = ownToken ? [ownToken, ...allies] : allies;
  if (tokens.length === 0) return { warnings: [{ key: "mirage.nobody" }] };

  const token = await pickToken(tokens, {
    title: localize("settings.mirage.name"),
    hint: localize("mirage.windowHint"),
    ok: { label: localize("mirage.confirm"), icon: "fas fa-eye-slash" },
  });
  if (!token) return {};
  return { data: { invisibleUuid: token.actor.uuid, name: token.name } };
}
