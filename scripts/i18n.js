import { MODULE_ID } from "./settings.js";

/**
 * A text to show later, which can be sent to another user's client. It is only
 * translated when it is shown, so everyone sees it in their own language.
 * @typedef {{key: string, data?: object}} Text
 */

/**
 * Translates one of this module's texts.
 * @param {string} key - The text's key in `lang/en.json`, without the module's ID.
 * @param {object} [data] - Values for the placeholders in the text.
 */
export function localize(key, data = {}) {
  return game.i18n.format(`${MODULE_ID}.${key}`, data);
}

/**
 * Translates a notification that starts with what it is about.
 * @param {string} title - A title that is already translated.
 * @param {Text} text - The rest of the notification.
 */
export function localizeNotification(title, { key, data }) {
  return localize("notifications.format", {
    title,
    message: localize(key, data),
  });
}
