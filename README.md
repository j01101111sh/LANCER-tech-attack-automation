# Lancer Tech Attack Automation

A Foundry VTT module designed to streamline and automate standard Tech Attacks and electronic warfare actions for the [Lancer TTRPG system](https://github.com/Eranziel/foundryvtt-lancer).

⚠️ **Compatibility Notice:** This module requires **Foundry VTT Version 13** and **Lancer system 3.0.0 or later**. Tables on Foundry VTT Version 12 should stay on [v1.2.0](https://github.com/j01101111sh/LANCER-tech-attack-automation/releases/tag/v1.2.0) of this module.

## Features

This module automates every invade that player characters can get from Lancer's data packs, and other effects of tech attacks, to reduce the bookkeeping for GMs and players.

Everything marked with 🎯 depends on whether the attack hit. Lancer only checks that if you select targets before you attack and Lancer's own attack automation setting is on.

### Where each invade comes from

A character needs the gear or talent in this table to use an invade. The levels are license levels.

| Invade                      | Source                                                            | License or rank             | Book                    |
| --------------------------- | ----------------------------------------------------------------- | --------------------------- | ----------------------- |
| **Fragment Signal**         | None, every character has it                                      | None                        | Core Book               |
| **Shrike Code**             | System: Neurospike                                                | SSC Dusk Wing, level 1      | Core Book               |
| **Mirage**                  | System: Neurospike                                                | SSC Dusk Wing, level 1      | Core Book               |
| **Stalk Prey**              | System: Hunter Logic Suite                                        | SSC Mourning Cloak, level 2 | Core Book               |
| **Terrify**                 | System: Hunter Logic Suite                                        | SSC Mourning Cloak, level 2 | Core Book               |
| **Puppet System**           | System: H0R_OS System Upgrade I                                   | HORUS Goblin, level 1       | Core Book               |
| **Eject Power Cores**       | System: H0R_OS System Upgrade I                                   | HORUS Goblin, level 1       | Core Book               |
| **Dimensional Emblems**     | System: H0R_OS System Upgrade III                                 | HORUS Goblin, level 3       | Core Book               |
| **Celestial Shackles**      | System: H0R_OS System Upgrade III                                 | HORUS Goblin, level 3       | Core Book               |
| **Beckon**                  | System: Beckoner                                                  | HORUS Manticore, level 1    | Core Book               |
| **Summon**                  | System: Beckoner                                                  | HORUS Manticore, level 1    | Core Book               |
| **Smite**                   | System: Smite                                                     | HORUS Manticore, level 2    | Core Book               |
| **Sear**                    | System: Smite                                                     | HORUS Manticore, level 2    | Core Book               |
| **Logic Bomb**              | System: Viral Logic Suite                                         | HORUS Minotaur, level 1     | Core Book               |
| **Banish**                  | System: Viral Logic Suite                                         | HORUS Minotaur, level 1     | Core Book               |
| **Ophidian Trek**           | System: Metafold Carver                                           | HORUS Minotaur, level 2     | Core Book               |
| **Fold Space**              | System: Metafold Carver                                           | HORUS Minotaur, level 2     | Core Book               |
| **Jam Cockpit**             | Talent: Hacker (SAFE_CRACKER)                                     | Talent rank 2               | Core Book               |
| **Disable Life Support**    | Talent: Hacker (SAFE_CRACKER)                                     | Talent rank 2               | Core Book               |
| **Hack./Slash**             | Talent: Hacker (SAFE_CRACKER)                                     | Talent rank 2               | Core Book               |
| **FLAW_plus**               | System: Purifying Code                                            | HORUS Kobold, level 3       | The Long Rim            |
| **FLAW_minus**              | System: Purifying Code                                            | HORUS Kobold, level 3       | The Long Rim            |
| **Eject Slag**              | System: IMMOLATE                                                  | HORUS Kobold, level 3       | The Long Rim            |
| **Molten Puncture**         | System: IMMOLATE                                                  | HORUS Kobold, level 3       | The Long Rim            |
| **Balance Control Lockout** | Core system: Advanced Intrusion Package, of the Chomolungma frame | GMS, level 0                | Operation Solstice Rain |
| **System Crusher**          | Core system: Advanced Intrusion Package, of the Chomolungma frame | GMS, level 0                | Operation Solstice Rain |

### Invades

The statuses in the effects of these invades become links that you can drag onto a token:

- **Fragment Signal:** Impaired and Slowed. Lancer's card has no text for this invade, so its description is added too, unless the attack missed every target.
- **Eject Power Cores:** Jammed. See also [Eject Power Cores damage](#after-a-hit).
- **Balance Control Lockout:** Prone and Immobilized.
- **Terrify:** Impaired. Its limit on movement isn't automated.
- **Logic Bomb:** Slowed. See also [Saves](#after-a-hit).
- **Smite:** Stunned. See also [Saves](#after-a-hit) and [Damage to the attacker](#after-a-hit).

**System Crusher** deals 4 heat instead of 2, both when it is rolled automatically and with the Roll Damage button. If applying that heat takes a target over its Heat Cap, another damage card offers the 4 burn. Resistance to heat and the multiplier picked on the card are taken into account. The burn isn't offered for targets that were already over their Heat Cap.

### After a hit

- **Invade heat** 🎯: Rolls the heat of an invade when it hits, and posts Lancer's damage card for the targets that were hit. Click that card to apply the heat. The Roll Damage button stays on the attack card, for example to add bonus damage.
- **Saves** 🎯: Adds buttons to Logic Bomb and Smite that roll the Systems saves of the characters they affect.
  - Smite asks the target that was hit. For Logic Bomb, the attacker first chooses who has to save, from a list of the characters within burst 2 of the target. The target and hostile characters are selected. The list can be changed until someone rolls.
  - The list only has tokens that you can see, and doesn't take elevation into account.
  - Whoever owns a character can roll its save, so the GM rolls for NPCs. This opens Lancer's own window, where you can add accuracy or difficulty. The number on the button is the attacker's save target.
  - The attack card shows who saved and who failed. A GM must be online when a player saves against an attack that someone else made.
- **Apply statuses** 🎯: Adds a button to the invades in the list above that applies their statuses to the targets that were hit.
  - For Logic Bomb and Smite, the button appears once a character has failed its save, and only affects characters that failed. It can be used again if more of them fail later.
  - Balance Control Lockout applies Prone, or Immobilized to targets that are already Prone.
  - The button appears for the GM and for whoever made the attack, as long as they own the attacker. It can be used once per attack, or again when more characters fail a save.
  - A GM must be online when a player uses it on targets they don't own.
  - Afterwards, the GM gets an Undo button that removes the statuses it added and makes it usable again. Statuses that a target already had stay.
- **Expire statuses:** Removes Impaired, Slowed, Jammed, Immobilized and Stunned at the end of the target's next turn, if the Apply button added them.
  - Statuses applied during the target's own turn last until the end of its following turn.
  - Slowed from Logic Bomb lasts until the target ends a turn that it isn't adjacent to any character. Hidden and defeated tokens don't count, and elevation isn't taken into account. This only works while the GM is viewing the target's scene. Otherwise the GM is asked to remove it by hand.
  - Prone stays, and so do statuses that were dragged on or came from another source.
  - This follows the turns in the combat tracker, and a GM must be online when the turn ends. Going back a turn doesn't count as ending it, and doesn't bring back statuses that already expired.
- **Eject Power Cores damage** 🎯: Adds a button that deals 2 energy damage to the characters adjacent to a target that was hit.
  - It first shows a list where you choose who takes the damage. Adjacent characters are selected, and other tokens up to 3 spaces away are listed in case you need them.
  - Drones count as characters. Mines and other deployables have to be selected by hand.
  - The list only has tokens that you can see, and doesn't take elevation into account.
  - Confirming the list posts Lancer's damage card. Click that card to apply the damage.
- **Sear heat** 🎯: Adds a button to Sear that rolls its heat. This replaces the automatic heat of the invade, so there is a single damage card.
  - It first shows a list where you choose which characters count. Characters of Size 1 or larger that are adjacent to the target are selected, including the attacker. Others up to 3 spaces away are listed in case you need them.
  - Each adds 2 heat, up to 6, to the 2 heat of the invade itself. The total is at most 8.
  - The list only has tokens that you can see, and doesn't take elevation into account.
- **Damage to the attacker** 🎯: Rolls the 1d6 AP energy damage that Smite and Sear deal to the attacker, and posts Lancer's damage card for it.
- **Move tokens** 🎯: Adds a button to invades that move characters. It first shows where the tokens would end up, highlighted on the scene for you. You can choose another space before anything moves.
  - **Beckon:** Swaps the attacker with the target, and rolls the 1d6+2 AP energy damage to the attacker. You are told if it fails because the target isn't a mech or is smaller than the attacker. Lancer doesn't say which NPCs are mechs, so all of them are allowed.
  - **Ophidian Trek:** Rolls 1d6+1 in chat, and teleports the target that many spaces directly toward the attacker, or next to it if that is closer. You are told that the teleport fails if a token is in the last space. Canceling keeps the roll for the next click.
  - **Summon:** Lists all characters within range 3 of the target, allies and the attacker included, and suggests a free space for each, as close to the target as possible.
  - **Puppet System:** Highlights every free space within the target's Speed. Choose where it ends up. The whole way counts as involuntary movement.
  - **Celestial Shackles:** Teleports the target back to its marked space, or as close as possible if that is taken. See **Celestial Shackles** below.
  - Spaces with other tokens are left out. Terrain and elevation aren't checked, so that is up to you.
  - A GM must be online when a player moves tokens they don't own. Afterwards, the GM gets a button that moves the tokens back. It doesn't undo damage.
  - This needs a scene with a grid.
- **Fold Space** 🎯: Adds a button that hides the target's token until the start of its next turn.
  - Its combatant stays in the combat tracker, so its turn can be started as usual. If its space was taken in the meantime, a message asks its player to move it to the closest free one.
  - The GM can bring it back early with a button on the attack card. It also returns when the scene ends: when a combat ends, or when the GM uses **Reset Limits**.
  - Only GMs can hide tokens, so one must be online.
- **Dimensional Emblems** 🎯: Adds a button to place the three constructs. Click three of the highlighted spaces on the scene, which are free, adjacent to the target and not adjacent to each other. If there isn't room for three, you place as many as fit.
  - The constructs are scene regions that everyone can see. When a character moves through one, Lancer's damage card with 2 heat is posted for it, and the construct disappears. This includes involuntary movement and teleporting into one, but not undoing a move. Elevation isn't taken into account.
  - The attack card has a button to delete each one, for the attacker and the GM. Use it when a Systems check destroys one, too.
  - Placing new ones removes the attacker's earlier ones. They also disappear when the scene ends: when a combat ends, or when the GM uses **Reset Limits**.
  - A GM must be online, because only GMs can add and remove regions. This needs a scene with a grid.
- **Eject Slag** 🎯: Draws the burst 2 area around the target as a scene region when the invade hits. It leaves out the target's own space, and stays where it is if the target moves.
  - When a character starts its turn in the area, or enters it for the first time in a round, a message asks for the Engineering save. Its button works like those of the other saves. If the save fails, Lancer's damage card with 2 heat and 1 burn is posted. If **Roll saves** is off, there is no button, so you roll the save and add the damage by hand.
  - Characters that are already in the area when it appears don't save until one of these happens. Outside of combat, every time a character enters counts. Elevation and line of sight aren't taken into account.
  - The area counts as difficult terrain when Foundry measures movement.
  - It disappears at the end of the attacker's next turn, or when the scene ends. The GM can remove it early with a button on the attack card.
  - A GM must be online, because only GMs can add regions. If there is none, the GM can draw the area later with a button on the attack card. This needs a scene with a grid.
- **1/scene limits** 🎯: Warns when an invade is used on a character again after its limit for the scene is used up. Nothing is blocked.
  - Eject Power Cores and System Crusher are limited to one hit on each character. Balance Control Lockout is only limited when it would Immobilize a character again.
  - Smite only counts targets that failed their save. If the saves setting is off, it counts every hit.
  - The attacker gets the warning before the roll, and it is added to the attack card if the attack hits.
  - Uses are counted for each target, no matter who the attacker was. Each hit is recorded on its attack card, so deleting a card takes back its use.
  - The records are cleared when a combat ends. The GM can also clear them at any time with **Reset Limits** in this module's settings.

### Lasting effects

These invades put an effect of their own on the target when they hit 🎯. It has an icon on the token, and its name says which invade and attacker it comes from.

- **Shrike Code:** Until the end of its next turn, the target takes 2 heat whenever it makes a basic, weapon or tech attack. Lancer's damage card for the heat appears after the attack window is confirmed, before the attack is rolled. Click that card to apply the heat.
- **Mirage:** Until the end of its next turn, the target treats one character as Invisible. The attacker chooses that character with a button on the attack card: itself, or an ally that is on the current scene. When the target attacks that character, its player gets a reminder to roll for the 50% chance to miss, before the attack window opens. Nobody gets Lancer's own Invisible status, because that would count for everyone.
- **Stalk Prey:** The target treats the attacker as Invisible, with the same reminder as Mirage, until it damages the attacker. The effect ends by itself when that damage is applied from one of Lancer's damage cards. It can't tell where burn and other damage comes from, so remove the effect by hand if that ends it. Using it on a new target ends it on the earlier one.
- **Banish:** Until the end of its next turn, the target takes 2 heat for every space it voluntarily moves, up to 6 heat in total. When its token moves, a message asks if the movement was voluntary. Roll the heat to get Lancer's damage card, or skip it if the character was pushed or pulled.
  - Whoever moved the token can answer, and so can the GM. Skipped moves don't count for the maximum.
  - Undoing a move and Lancer's Forced Move don't ask. A teleport counts as one space.
- **Molten Puncture:** The same as Banish, with burn instead of heat.
- **Jam Cockpit:** The effect explains that nobody can Mount or Dismount the target. It lasts until the target succeeds on an Engineering check as a full action. Whoever owns the target gets a button for that check on the attack card, which opens Lancer's own window. Success is 10 or higher.
- **Disable Life Support:** The target has +1 Difficulty on all saves, until it succeeds on a Systems check as a quick action. The button for that check works like the one of Jam Cockpit.
  - Saves that this module rolls include the Difficulty. You can see it in Lancer's window.
  - For other rolls with a stat, whoever rolls gets a reminder to add it if the roll is a save, because Lancer rolls checks and saves the same way.
- **Hack./Slash:** The effect explains that the target can't take or benefit from Quick or Full Tech actions. It ends when the target gets the Shut Down status, or succeeds on a Systems check as a quick action. The button for that check works like the one of Jam Cockpit. The target's player gets a warning before a tech attack, but can still make it. Other tech actions can't be detected.
- **FLAW_plus:** At the end of the target's next turn, the GM gets a message that asks if the target takes the damage, which depends on what is adjacent to it. The message lists adjacent characters and suggests an answer. Terrain can't be detected, so the GM has the last word.
  - Rolling the damage posts Lancer's damage card with 1d6+2 AP explosive damage. The effect ends either way.
  - This happens even if **Expire statuses** is off. The GM has to be viewing the target's scene to get a suggestion and to roll the damage.
- **FLAW_minus:** The same as FLAW_plus, but the target takes the damage if something is adjacent to it. A character can only have one of the two effects, so the newest replaces the other.

- **Celestial Shackles:** Remembers the space that the target was in when it was hit. For targets that occupy several spaces, the attacker first chooses one with a button on the attack card.
  - Once the target has left that space, the attacker can teleport it back with a button on the card, which ends the effect. The button works at any time, so using it only on the attacker's turn is up to you. If the GM moves the token back, the effect stays gone.
  - The target gets a button for the Systems save as a quick action, against the attacker's save target.
  - It also ends with the scene: when a combat ends, or when the GM uses **Reset Limits**.

A GM must be online when a player hits a target they don't own. If there is none, a button on the attack card applies the effect later. The GM can undo it there too, and it can be removed by hand like any other effect. Effects that last until the end of the target's next turn follow the same rules as [Expire statuses](#after-a-hit).

### Data Siphon

Adds a button that scans the targets to tech attacks made by characters with the Data Siphon trait of the Chomolungma. It works whether or not the attack hit, but you have to select targets before you attack.

- Only hostile targets are scanned, and they have to be NPCs.
- The button appears for the GM and for whoever made the attack, as long as they own the attacker. It can be used once per attack.
- It uses Lancer's built-in Scan. The results are visible to everyone, whatever chat visibility setting the user has. A crosshair on each scan card pans to the scanned token and pings it.
- If Lancer's scan output setting includes the journal, the results are also saved there, without opening the entry. If it is journal only, there is no scan card in chat, but everyone can open the entry.

### Renamed gear and statuses

Gear and statuses are recognized by their Lancer IDs, so you can rename them and give attacks custom titles.

## Settings

Each automation has its own setting, so you can turn off the ones your table prefers to handle by hand. They are in **Game Settings > Configure Settings**, under this module's name. All of them are on by default, only the GM can change them, and changes apply without a reload. Attack cards that are already in chat keep their links and buttons.

| Setting                      | When it's off                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| **Fragment Signal**          | Basic invades don't get a description or an Apply button.                          |
| **Eject Power Cores**        | Jammed stays plain text in the effect, and there is no Apply button.               |
| **Eject Power Cores damage** | It has no button for the damage to adjacent characters.                            |
| **Balance Control Lockout**  | Prone and Immobilized stay plain text in the effect, and there is no Apply button. |
| **System Crusher**           | It deals 2 heat like other invades, and burn isn't offered.                        |
| **Terrify**                  | Impaired stays plain text in the effect, and there is no Apply button.             |
| **Logic Bomb**               | Slowed stays plain text in the effect, and there are no saves or Apply button.     |
| **Smite**                    | Stunned stays plain text in the effect, and nothing is rolled or applied.          |
| **Shrike Code**              | The target isn't marked, and takes no heat when it attacks.                        |
| **Mirage**                   | There is no button to choose a character, and no reminder.                         |
| **Stalk Prey**               | The target isn't marked, and gets no reminder.                                     |
| **Banish**                   | The target isn't marked, and moving has no effect.                                 |
| **Molten Puncture**          | The target isn't marked, and moving has no effect.                                 |
| **Jam Cockpit**              | The target isn't marked, and there is no button for the check.                     |
| **Disable Life Support**     | The target isn't marked, and its saves don't change.                               |
| **Hack./Slash**              | The target isn't marked, and there are no warnings.                                |
| **FLAW_plus**                | The target isn't marked, and takes no damage.                                      |
| **FLAW_minus**               | The target isn't marked, and takes no damage.                                      |
| **Sear**                     | It deals 2 heat like other invades, and no damage to the attacker.                 |
| **Beckon**                   | It has no button to swap places, and rolls no damage to the attacker.              |
| **Ophidian Trek**            | It has no button to teleport the target.                                           |
| **Summon**                   | It has no button to pull the characters.                                           |
| **Puppet System**            | It has no button to move the target.                                               |
| **Celestial Shackles**       | No space is remembered, and there are no buttons for the teleport and the save.    |
| **Fold Space**               | It has no button to hide the target.                                               |
| **Dimensional Emblems**      | It has no button to place constructs. Constructs on the scene still work.          |
| **Eject Slag**               | No area is drawn. Areas that are already on the scene still work.                  |
| **Roll saves**               | There are no buttons for saves, and none to apply Slowed or Stunned.               |
| **Apply statuses button**    | Statuses are only applied by dragging them.                                        |
| **Expire statuses**          | Statuses and lasting effects stay until they are removed by hand.                  |
| **Track 1/scene limits**     | Uses aren't recorded, and there are no warnings.                                   |
| **Data Siphon**              | Tech attacks don't get the scan button.                                            |
| **Roll invade heat**         | Heat is only rolled with the Roll Damage button on the attack card.                |

## Usage

Turn the module on in your world, select your targets, and make tech attacks from the character sheet as usual. The links, buttons and damage cards appear in chat.

## Translations

The module is available in English and Spanish, and follows the language that each user picks in Foundry. In Spanish, the names of invades and statuses stay in English, because that is how Lancer shows them.

All of the module's text is in [`lang/en.json`](lang/en.json). To translate it into another language:

1. Copy that file to one named after your language's code, such as `lang/de.json`.
2. Translate the text on the right. Leave the keys on the left as they are, and also the names in curly brackets, such as `{name}`. They are replaced with other text, and you can move them around in the sentence.
3. Add the file to `languages` in `module.json`, with the language's code, its name and the path of the file.

Text that you leave out is shown in English. The effects of invades come from the Lancer data in your world, so they aren't part of this file. The module only recognizes invades and statuses in them if that data is in English.

## Development

The tests run against a simulated Foundry, so they don't need a Foundry license or a running world. With Node 22 or later:

```sh
npm install
npm test
```
