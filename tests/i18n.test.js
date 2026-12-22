import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { MODULE_ID } from "../scripts/settings.js";
import { getEnglish, setupFoundry } from "./helpers/foundry.js";

const ROOT = new URL("../", import.meta.url);

const scripts = readdirSync(new URL("scripts/", ROOT), { recursive: true })
  .filter((file) => file.endsWith(".js"))
  .map((file) => readFileSync(new URL(`scripts/${file}`, ROOT), "utf8"));

/** Lists the keys of all texts in part of the language file. */
function listKeys(texts, prefix = "") {
  return Object.entries(texts).flatMap(([key, value]) =>
    typeof value === "string"
      ? [prefix + key]
      : listKeys(value, `${prefix}${key}.`),
  );
}

/** Finds every match of a pattern's first group in the scripts. */
const findAll = (pattern) =>
  scripts.flatMap((script) => [...script.matchAll(pattern)].map((m) => m[1]));

/** The keys that Foundry translates itself, without the module's ID. */
function getSettingKeys() {
  const { configs, menus } = game.settings;
  return [...configs.values(), ...menus.values()]
    .flatMap(({ name, hint, label }) => [name, hint, label])
    .filter((key) => key !== undefined)
    .map((key) => {
      assert.ok(key.startsWith(`${MODULE_ID}.`), key);
      return key.slice(MODULE_ID.length + 1);
    });
}

const texts = getEnglish(MODULE_ID);
const keys = listKeys(texts);

/**
 * The keys in the scripts: everything passed to `localize` directly, and every
 * other string that starts with a group of texts, such as "saves.failed".
 */
const usedKeys = [
  ...findAll(/\blocalize\(\s*"([^"]*)"/g),
  ...findAll(/\bkey: "([^"]*)"/g),
  ...findAll(
    new RegExp(`"((?:${Object.keys(texts).join("|")})\\.[^"]*)"`, "g"),
  ),
];

beforeEach(() => setupFoundry());

test("every text that the scripts use is in the English file", () => {
  const missing = [...usedKeys, ...getSettingKeys()].filter(
    (key) => !keys.includes(key),
  );

  assert.deepEqual(missing, []);
});

test("every text in the English file is used", () => {
  const used = new Set([...usedKeys, ...getSettingKeys()]);

  assert.deepEqual(
    keys.filter((key) => !used.has(key)),
    [],
  );
});

/** The module's texts in a language file, by key. */
function readTexts(path) {
  const file = JSON.parse(readFileSync(new URL(path, ROOT), "utf8"));
  const getText = (key) =>
    key.split(".").reduce((value, part) => value?.[part], file[MODULE_ID]);
  return new Map(listKeys(file[MODULE_ID]).map((key) => [key, getText(key)]));
}

test("the Spanish file has every text", () => {
  const spanish = readTexts("lang/es.json");

  assert.deepEqual(
    keys.filter((key) => !spanish.get(key)),
    [],
  );
});

test("every language in the manifest has a file with known texts and placeholders", () => {
  const { languages } = JSON.parse(
    readFileSync(new URL("module.json", ROOT), "utf8"),
  );
  assert.ok(languages.some(({ lang }) => lang === "en"));
  const english = readTexts("lang/en.json");
  const getPlaceholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

  for (const { path } of languages) {
    assert.ok(existsSync(new URL(path, ROOT)), path);
    for (const [key, text] of readTexts(path)) {
      assert.ok(english.has(key), `${path}: ${key}`);
      assert.deepEqual(
        getPlaceholders(text),
        getPlaceholders(english.get(key)),
        `${path}: ${key}`,
      );
    }
  }
});
