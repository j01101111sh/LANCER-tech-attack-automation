/** The callbacks that wait for the next damage to each actor. */
const watchers = new WeakMap();

function getCondition({ system }) {
  return {
    health: (system.hp?.value ?? 0) + (system.overshield?.value ?? 0),
    heat: system.heat?.value ?? 0,
    maxHeat: system.heat?.max ?? 0,
  };
}

/**
 * Calls a function after Lancer has applied damage to an actor the next time, with
 * its condition before and after. This accounts for armor, resistance, and the
 * multiplier picked on the card.
 * @param {Actor} actor
 * @param {Function} callback - Gets `health`, which includes overshield, `heat` and
 * `maxHeat` from before and after the damage.
 */
function watchDamage(actor, callback) {
  const callbacks = watchers.get(actor);
  if (callbacks) {
    callbacks.push(callback);
    return;
  }

  watchers.set(actor, [callback]);
  actor.damageCalc = async function (...args) {
    // Removing the override uncovers the class's own method
    delete actor.damageCalc;
    const current = watchers.get(actor);
    watchers.delete(actor);

    const before = getCondition(this);
    const result = await this.damageCalc(...args);
    const after = getCondition(this);
    for (const call of current) await call(before, after);
    return result;
  };
}

/**
 * Watches the buttons on one of Lancer's damage cards that apply its damage.
 * @param {HTMLElement} html - The card.
 * @param {Function} onApply - Gets the token that is about to be damaged. Returns
 * the callback for `watchDamage`, or nothing to ignore this token.
 */
export function watchDamageCard(html, onApply) {
  // This runs while the click is still on its way to the button, so it is always
  // done before Lancer's own handler starts
  const onClick = (event) => {
    if (!event.target.closest(".lancer-damage-apply")) return;
    const { target } = event.target.closest("[data-target]").dataset;
    const token = fromUuidSync(target);
    // Lancer doesn't let users damage actors that they don't own
    if (!token?.actor?.isOwner) return;
    const callback = onApply(token);
    if (callback) watchDamage(token.actor, callback);
  };
  html.addEventListener("click", onClick, { capture: true });
}
