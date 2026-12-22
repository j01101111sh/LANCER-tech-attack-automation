# Lancer Tech Attack Automation

A Foundry VTT module designed to streamline and automate standard Tech Attacks and electronic warfare actions for the [Lancer TTRPG system](https://github.com/Eranziel/foundryvtt-lancer).

⚠️ **Compatibility Notice:** This module requires **Foundry VTT Version 13** and **Lancer system 3.0.0 or later**. Foundry VTT Version 12 is no longer supported.

## Features

This module automates several common Invade options and tech actions, reducing the manual book-keeping for GMs and players. Based on the included scripts, it currently supports automation for:

- **Fragment Signal:** Adds a description for this invade option with drag-and-droppable statuses, unless the attack missed every target.
- **Eject Power Cores:** Turns the Jammed conditions in the description to drag-and-droppable statuses to easily apply them on a hit.
- **Eject Power Cores damage:** Adds a button that deals 2 energy damage to the characters adjacent to a target that was hit. It first shows a list where you choose who takes the damage. Adjacent characters are selected, and tokens up to 3 spaces away are listed in case you need them. Mines and other deployables have to be selected by hand, but drones count as characters. Confirming the list posts Lancer's damage card, and clicking that card applies the damage. The list only has tokens that you can see, and doesn't take elevation into account. Like the Apply button, it needs targets to be selected and Lancer's attack automation to be on.
- **Data Siphon:** Automates the effects of the Data Siphon trait of the Chomolungma by adding a button to scan after every tech attack for attackers with the trait. The button only appears for the GM and for whoever made the attack, as long as they own the attacker. It can be used once per attack and only scans hostile targets. It uses the Lancer system's built-in Scan, which only works on NPCs. Scan results are visible to everyone, whatever chat visibility setting the user has. If the system's scan output setting is journal only, the results go to a journal entry that everyone can open instead of chat. Journal entries are saved without opening. A crosshair on each scan card pans to the scanned token and pings it.
- **Balance Control Lockout:** Turns the Prone and Immobilized conditions in the description to drag-and-droppable statuses to easily apply them on a hit.
- **System Crusher:** Raises the heat of this invade to 4, both when it is rolled automatically and with the Roll Damage button. If applying that heat takes a target over its Heat Cap, another damage card offers the 4 burn. Resistance to heat and the multiplier picked on the card are taken into account. The burn isn't offered for targets that were already over their Heat Cap.
- **Terrify:** Turns Impaired in the description to a drag-and-droppable status.
- **Logic Bomb:** Turns Slowed in the description to a drag-and-droppable status, for each character that fails its save.
- **Smite:** Turns Stunned in the description to a drag-and-droppable status, for when the target fails its save. The damage to the attacker isn't automated.
- **Apply statuses:** Adds a button to Fragment Signal, Eject Power Cores, Terrify and Balance Control Lockout that applies their statuses to the targets that were hit. Balance Control Lockout applies Prone, or Immobilized to targets that are already Prone. The button appears for the GM and for whoever made the attack, as long as they own the attacker, and can be used once per attack. After that, the GM gets an Undo button that removes the statuses it added and makes it usable again. Statuses that a target already had stay. A GM must be online when a player uses it on targets they don't own. This needs targets to be selected and Lancer's own attack automation setting to be on, because otherwise Lancer doesn't check whether the attack hit.
- **Expire statuses:** Removes Impaired, Slowed, Jammed and Immobilized at the end of the target's next turn, if the Apply button added them. If they were applied during the target's own turn, they last until the end of its following turn. Prone stays, and so do statuses that were dragged on or came from another source. This follows the turns in the combat tracker, and a GM must be online when the turn ends. Going back a turn doesn't count as ending it, and doesn't bring back statuses that already expired.
- **1/scene limits:** Warns when Eject Power Cores or System Crusher is used on a character that it already hit this scene, or when Balance Control Lockout would Immobilize a character again. Smite also warns after its first hit, whether or not it Stunned, because this module doesn't see the save. The attacker gets the warning before the roll, and it is added to the attack card if the attack hits. Nothing is blocked. Each hit is recorded on its attack card, so deleting a card takes back its use. The records are cleared when a combat ends, and the GM can clear them at any time with **Reset Limits** in this module's settings. Uses are counted for each target, no matter who the attacker was. This needs targets to be selected and Lancer's attack automation to be on.
- **Invade heat:** Rolls the heat of an invade when it hits, and posts Lancer's damage card for the targets that were hit. Click that card to apply the heat. This needs targets to be selected and Lancer's own attack automation setting to be on, because otherwise Lancer doesn't check whether the attack hit. The Roll Damage button stays on the attack card, for example to add bonus damage.

Gear and statuses are recognized by their Lancer IDs, so you can rename them and give attacks custom titles.

## Settings

Each automation has its own setting, so you can turn off the ones your table prefers to handle by hand. They are in **Game Settings > Configure Settings**, under this module's name. All of them are on by default, only the GM can change them, and changes apply to new attacks without a reload.

| Setting                      | When it's off                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| **Fragment Signal**          | Basic invades don't get a description.                                                   |
| **Eject Power Cores**        | Jammed stays plain text in the effect.                                                   |
| **Eject Power Cores damage** | It has no button for the damage to adjacent characters. Buttons on earlier attacks stay. |
| **Balance Control Lockout**  | Prone and Immobilized stay plain text in the effect.                                     |
| **System Crusher**           | It deals 2 heat like other invades, and burn isn't offered.                              |
| **Terrify**                  | Impaired stays plain text in the effect.                                                 |
| **Logic Bomb**               | Slowed stays plain text in the effect.                                                   |
| **Smite**                    | Stunned stays plain text in the effect.                                                  |
| **Apply statuses button**    | Statuses are only applied by dragging them. Buttons on earlier attacks stay.             |
| **Expire statuses**          | Statuses stay until they are removed by hand.                                            |
| **Track 1/scene limits**     | Uses aren't recorded, and there are no warnings.                                         |
| **Data Siphon**              | Tech attacks don't get the scan button. Buttons on earlier attacks stay.                 |
| **Roll invade heat**         | Heat is only rolled with the Roll Damage button on the attack card.                      |

## Usage

Once the module is active, the automated scripts hook directly into the Lancer system's attack resolution flow.

## Development

The tests run against a simulated Foundry, so they don't need a Foundry license or a running world. With Node 22 or later:

```sh
npm install
npm test
```
