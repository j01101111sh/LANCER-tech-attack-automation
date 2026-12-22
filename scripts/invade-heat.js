import { MODULE_ID } from "./settings.js";

const SKIP_DAMAGE_HUD = `${MODULE_ID}.skipDamageHUD`;

/** Lancer's damage roll without its damage window. Set while Lancer initializes. */
let InvadeHeatFlow = null;

/**
 * Creates a copy of Lancer's damage roll that doesn't open the damage window.
 * Other damage rolls still open it.
 */
export function registerInvadeHeatFlow(flowSteps, flows) {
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
  InvadeHeatFlow = class InvadeHeatFlow extends DamageRollFlow {
    static steps = DamageRollFlow.steps.map((step) =>
      step === "showDamageHUD" ? SKIP_DAMAGE_HUD : step,
    );
  };
}

/**
 * Rolls the heat of an invade and prints Lancer's damage card for the targets
 * that were hit. This matches the "Roll Damage" button on the attack's card.
 * Without targets, Lancer doesn't know if the attack hit, so nothing is rolled.
 */
export async function rollInvadeHeat({ actor, item, data }) {
  if (!data.invade) return;
  const hits = data.hit_results.filter((result) => result.hit);
  if (hits.length === 0) return;

  // The flow is given the actor even if an item was used. Lancer refuses to roll
  // damage for some items, such as NPC tech, and the item isn't needed.
  await new InvadeHeatFlow(actor, {
    title: `${item?.name || actor.name} DAMAGE`,
    invade: true,
    hit_results: hits,
    damage: [{ type: "Heat", val: "2" }],
  }).begin();
}
