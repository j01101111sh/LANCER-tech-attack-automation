const MODULE_ID = "lancer-tech-attack-automation";

/**
 * Whether two token dispositions are hostile to each other. Neutral and secret
 * tokens aren't hostile to anyone.
 */
function areHostile(dispositionA, dispositionB) {
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  return (
    (dispositionA === FRIENDLY && dispositionB === HOSTILE) ||
    (dispositionA === HOSTILE && dispositionB === FRIENDLY)
  );
}

/**
 * Finds the attacker's disposition from its token on the scene, falling back to
 * the actor's default for when it has none.
 */
function getAttackerDisposition(actor) {
  const token = actor.token ?? actor.getActiveTokens()[0]?.document;
  return (token ?? actor.prototypeToken).disposition;
}

/**
 * Whether the current user may use the Data Siphon button on a message. They must
 * own the attacker, and be able to update the message so its use can be saved.
 * GMs can always do both.
 */
function canUseDataSiphon(message) {
  const attacker = game.actors.get(message.speaker?.actor);
  return !!attacker?.isOwner && message.canUserModify(game.user, "update");
}

/**
 * Adds a button to a scan card's header that pans to the scanned token and pings
 * it.
 */
function addPingButton(html, tokenId) {
  const header = html.querySelector(".lancer-header");
  if (!header) return;

  header.insertAdjacentHTML(
    "beforeend",
    `<a class="ping-target-btn" title="Ping Target" style="cursor: pointer; margin-left: 8px;">
        <i class="fas fa-crosshairs"></i>
    </a>`,
  );
  header.querySelector(".ping-target-btn").addEventListener("click", (ev) => {
    ev.preventDefault();
    const token = canvas.tokens.get(tokenId);
    if (!token) {
      ui.notifications.warn(
        "Data Siphon: Target token is no longer on the current scene.",
      );
      return;
    }
    canvas.animatePan({
      x: token.center.x,
      y: token.center.y,
      duration: 250,
    });
    canvas.ping(token.center);
  });
}

/**
 * Stops Lancer's Scan from opening the journal entry it writes. The entry is
 * still created or updated, and one that is already open still refreshes.
 * @returns {Function} Call this after the scan to restore normal behavior.
 */
function keepScanJournalClosed() {
  const sheets = [];
  const blockOpening = (entry) => {
    const sheet = entry.sheet;
    if (!sheet) return;
    const render = sheet.render;
    sheet.render = function (...args) {
      return this.rendered ? render.apply(this, args) : this;
    };
    sheets.push(sheet);
  };

  // The scan updates an entry in this folder, or creates a new one
  game.journal
    .filter((entry) => entry.folder?.name === "SCAN Database")
    .forEach(blockOpening);
  const hookId = Hooks.on("createJournalEntry", (entry, options, userId) => {
    if (userId === game.user.id && entry.name.startsWith("SCAN:"))
      blockOpening(entry);
  });

  return () => {
    Hooks.off("createJournalEntry", hookId);
    // Removing the override uncovers the class's own render method
    for (const sheet of sheets) delete sheet.render;
  };
}

/**
 * Runs Lancer's built-in Scan on each target, one at a time. The resulting chat
 * cards are visible to everyone.
 * @param {Actor} attacker - The actor performing the scan.
 * @param {string[]} targetIds - IDs of the tokens to scan.
 */
async function scanTargets(attacker, targetIds) {
  for (const id of targetIds) {
    const token = canvas.tokens.get(id);
    if (!token) {
      ui.notifications.warn(
        "Data Siphon: Target token is no longer on the current scene.",
      );
      continue;
    }
    if (!token.actor?.is_npc()) {
      ui.notifications.warn(
        `Data Siphon: ${token.name} can't be scanned because it isn't an NPC.`,
      );
      continue;
    }

    // Lancer's Scan follows the user's chat visibility setting, but Data Siphon
    // results are always public. The flag adds the ping button when the card is
    // rendered. Only this scan's card is changed.
    const hookId = Hooks.on("preCreateChatMessage", (message) => {
      if (
        message.speaker?.actor !== attacker.id ||
        !message.content?.includes("scan-result")
      )
        return;
      message.updateSource({
        whisper: [],
        blind: false,
        flavor: "",
        flags: { [MODULE_ID]: { scannedTokenId: id } },
      });
    });

    const restoreJournals = keepScanJournalClosed();
    try {
      await attacker.beginScanFlow(token);
    } catch (error) {
      // One failed scan shouldn't stop the remaining targets
      console.error("Lancer Tech Attack Automation | Scan failed:", error);
      ui.notifications.error(
        `Data Siphon: The scan of ${token.name} failed. See the console for details.`,
      );
    } finally {
      Hooks.off("preCreateChatMessage", hookId);
      restoreJournals();
    }
  }
}

/**
 * The tech attack whose chat card is being printed, if Data Siphon applies to
 * it: the attacker's UUID and the IDs of its hostile targets.
 */
let currentAttack = null;

/**
 * Whether an actor has the Data Siphon trait. The Chomolungma is found by its
 * Lancer ID, so it can be renamed. Homebrew versions of the trait have no known
 * ID, so an item named "Data Siphon" also counts.
 */
function hasDataSiphon(actor) {
  return actor.items.some(
    (i) =>
      i.system.lid === "mf_chomolungma" ||
      i.name.toLowerCase() === "data siphon",
  );
}

/**
 * Runs right before a tech attack's chat card is printed, and finds the targets
 * that Data Siphon can scan.
 */
export function prepareDataSiphonAttack({ actor }) {
  currentAttack = null;
  if (!hasDataSiphon(actor)) return;

  // The trait only applies to tech attacks against hostile characters
  const disposition = getAttackerDisposition(actor);
  const targetIds = Array.from(game.user.targets)
    .filter((t) => areHostile(disposition, t.document.disposition))
    .map((t) => t.id);
  if (targetIds.length === 0) {
    console.warn(
      "Lancer Tech Attack Automation | No hostile targets selected, aborting.",
    );
    return;
  }
  currentAttack = { attackerUuid: actor.uuid, targetIds };
}

/** Runs right after a tech attack's chat card is printed. */
export function clearDataSiphonAttack() {
  currentAttack = null;
}

export function initDataSiphonHooks() {
  // ==========================================
  // 1. PRE-CREATE HOOK: Save the Targets
  // ==========================================
  Hooks.on("preCreateChatMessage", (message, data, options, userId) => {
    if (!currentAttack || userId !== game.user.id) return;

    // Another message could be created while the card is being printed
    const attackerUuid = message.getFlag("lancer", "attackData.attackerUuid");
    if (attackerUuid !== currentAttack.attackerUuid) return;

    message.updateSource({
      flags: {
        [MODULE_ID]: { dataSiphonTargetIds: currentAttack.targetIds },
      },
    });
  });

  // ==========================================
  // 2. RENDER HOOK: Inject the Button & Listeners
  // ==========================================
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const scannedTokenId = message.getFlag(MODULE_ID, "scannedTokenId");
    if (scannedTokenId) addPingButton(html, scannedTokenId);

    // -----------------------------------------------------
    // Logic for Execute Data Siphon Button
    // -----------------------------------------------------
    const targetIds = message.getFlag(MODULE_ID, "dataSiphonTargetIds");
    if (!targetIds || targetIds.length === 0) return;
    if (!canUseDataSiphon(message)) return;

    const used = message.getFlag(MODULE_ID, "dataSiphonUsed");

    const buttonHtml = `
        <div class="lancer data-siphon-container" style="margin-top: 5px; border-top: 1px solid var(--color-border-dark); padding-top: 5px;">
            <button class="data-siphon-btn flow-button lancer-button" ${used ? "disabled" : ""}>
                ${
                  used
                    ? '<i class="fas fa-check"></i> Data Siphon Used'
                    : '<i class="fas fa-satellite-dish"></i> Execute Data Siphon'
                }
            </button>
        </div>
    `;

    const messageContent = html.querySelector(".message-content");
    if (messageContent) {
      messageContent.insertAdjacentHTML("beforeend", buttonHtml);
    }

    const btn = html.querySelector(".data-siphon-btn");
    if (btn) {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const btn = ev.currentTarget;

        if (btn.disabled || message.getFlag(MODULE_ID, "dataSiphonUsed"))
          return;
        btn.disabled = true;

        // Leave the button usable if there is nothing to scan on this scene
        if (!targetIds.some((id) => canvas.tokens.get(id))) {
          ui.notifications.warn(
            "Data Siphon: None of the targets are on the current scene.",
          );
          btn.disabled = false;
          return;
        }

        // Saving the flag re-renders the message with the button disabled
        await message.setFlag(MODULE_ID, "dataSiphonUsed", true);
        await scanTargets(game.actors.get(message.speaker.actor), targetIds);
      });
    }
  });
}
