import { addCardFlags, clearCardFlags } from "./chat-cards.js";
import { MODULE_ID } from "./settings.js";

const SKIP_DAMAGE_HUD = `${MODULE_ID}.skipDamageHUD`;
const BEFORE_CARD = `${MODULE_ID}.beforeDamageCard`;
const AFTER_CARD = `${MODULE_ID}.afterDamageCard`;

/** Lancer's damage roll without its damage window. Set while Lancer initializes. */
let QuickDamageFlow = null;

/**
 * Creates a copy of Lancer's damage roll that doesn't open the damage window.
 * Other damage rolls still open it. Both can add this module's flags to the card
 * they print, from `cardFlags` in their data.
 */
export function registerDamageRollSteps(flowSteps, flows) {
  flowSteps.set(BEFORE_CARD, async ({ actor, data }) => {
    clearCardFlags();
    if (data.cardFlags) addCardFlags(actor, data.cardFlags);
    return true;
  });
  flowSteps.set(AFTER_CARD, async () => {
    clearCardFlags();
    return true;
  });
  // The steps after the window read the damage from its data. Values that are
  // set for each target can be left out, because the roll's own are used then.
  flowSteps.set(SKIP_DAMAGE_HUD, async ({ data }) => {
    data.damage_hud_data = {
      base: { total: { damage: data.damage, bonusDamage: data.bonus_damage } },
      targets: [],
    };
    return true;
  });

  const DamageRollFlow = flows.get("DamageRollFlow");
  DamageRollFlow.insertStepBefore("printDamageCard", BEFORE_CARD);
  DamageRollFlow.insertStepAfter("printDamageCard", AFTER_CARD);
  QuickDamageFlow = class QuickDamageFlow extends DamageRollFlow {
    // Lancer targets the tokens for the window, which would change the targets
    // of the user's next attack
    static steps = DamageRollFlow.steps
      .filter((step) => step !== "setDamageTargets")
      .map((step) => (step === "showDamageHUD" ? SKIP_DAMAGE_HUD : step));
  };
}

/**
 * Rolls damage and prints Lancer's damage card, without opening the damage
 * window. The damage is only dealt when someone clicks the card.
 * @param {Actor} actor - The actor that deals the damage.
 * @param {object} data - The data of Lancer's damage roll.
 * @param {object} [cardFlags] - Flags of this module to add to the card.
 */
export async function rollDamage(actor, data, cardFlags) {
  const flow = new QuickDamageFlow(actor, data);
  // Lancer's constructor drops data that it doesn't know
  flow.state.data.cardFlags = cardFlags;
  await flow.begin();
}
