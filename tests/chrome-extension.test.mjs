import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  assertExtensionEnabled,
  normalizeExtensionConfig,
  validateAdvisorRequest,
} from "../chrome-extension/bridge-core.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionRoot = path.resolve(here, "..", "chrome-extension");

test("MV3 package has minimum permissions and bundles all executable code", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(extensionRoot, "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions.sort(), ["storage"]);
  assert.deepEqual(manifest.host_permissions.sort(), [
    "https://zephyrlabs.cloud/*",
  ]);
  assert.equal(manifest.background.service_worker, "service-worker.js");
  assert.deepEqual(manifest.icons, {
    16: "icons/icon16.png",
    32: "icons/icon32.png",
    48: "icons/icon48.png",
    128: "icons/icon128.png",
  });
  assert.deepEqual(manifest.content_scripts[0].matches.sort(), [
    "https://*.boardgamearena.com/*",
    "https://boardgamearena.com/*",
    "https://game.hullqin.cn/ccbs/*",
  ]);
  assert.ok(!JSON.stringify(manifest).includes("http://*/*"));
  assert.ok(!JSON.stringify(manifest).includes("https://*/*"));
  for (const relative of [
    "service-worker.js",
    "content-bridge.js",
    "page-bootstrap.js",
    "bga-d3-driver.js",
    "hullqin-driver.js",
    "options.js",
    "icons/icon16.png",
    "icons/icon32.png",
    "icons/icon48.png",
    "icons/icon128.png",
  ]) {
    assert.ok(fs.existsSync(path.join(extensionRoot, relative)), `${relative} must be packaged`);
  }
});

test("advisor proxy permits inference only from Hullqin pages on the pinned cloud route", () => {
  const pageUrl = "https://boardgamearena.com/9/splendor?table=551097110";
  const inferBody = JSON.stringify({
    platform: "bga",
    game_id: "551097110",
    state: {
      bankCard: [
        [null, null, null, null],
        [null, null, null, null],
        [null, null, null, null],
      ],
      bankLeftCardCount: [40, 30, 20],
      bankGem: [4, 4, 4, 4, 4, 5],
      playerGem: [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]],
      playerCard: [[], []],
      playerBooked: [[], []],
      playerNoble: [[], []],
      bankNoble: [],
      waitFor: 0,
      bot_seat: 0,
    },
    thinking_strength: "high",
  });
  assert.throws(
    () => validateAdvisorRequest({
      method: "POST",
      url: "https://zephyrlabs.cloud/api/geminus/v1/infer",
      body: inferBody,
    }, { pageUrl }),
    /only from a Hullqin page/,
  );
  const hullqinBody = JSON.stringify({
    ...JSON.parse(inferBody),
    platform: "hullqin",
    game_id: "aigym:1786320000123",
  });
  assert.equal(
    validateAdvisorRequest({
      method: "POST",
      url: "https://zephyrlabs.cloud/api/geminus/v1/infer",
      body: hullqinBody,
    }, { pageUrl: "https://game.hullqin.cn/ccbs/aigym" }).method,
    "POST",
  );
  assert.equal(
    validateAdvisorRequest({ method: "GET", url: "https://zephyrlabs.cloud/api/geminus/health" }, { pageUrl }).method,
    "GET",
  );
  for (const url of [
    "http://zephyrlabs.cloud/api/geminus/v1/infer",
    "https://zephyrlabs.cloud/api/geminus/admin",
    "https://evil.example/api/geminus/v1/infer",
    "https://user@zephyrlabs.cloud/api/geminus/v1/infer",
  ]) {
    assert.throws(() => validateAdvisorRequest({ method: "GET", url }, { pageUrl }), /refused/);
  }
  assert.throws(
    () => validateAdvisorRequest({ method: "DELETE", url: "https://zephyrlabs.cloud/api/geminus/health" }, { pageUrl }),
    /method/,
  );
  assert.throws(
    () => validateAdvisorRequest({ method: "GET", url: "https://zephyrlabs.cloud/api/geminus/health" }),
    /BGA page/,
  );
  assert.throws(
    () => validateAdvisorRequest({
      method: "POST",
      url: "https://zephyrlabs.cloud/api/geminus/v1/infer",
      body: JSON.stringify({ ...JSON.parse(hullqinBody), thinking_strength: "unbounded" }),
    }, { pageUrl: "https://game.hullqin.cn/ccbs/aigym" }),
    /payload/,
  );
  assert.throws(
    () => validateAdvisorRequest({
      method: "POST",
      url: "https://zephyrlabs.cloud/api/geminus/v1/infer",
      body: JSON.stringify({ ...JSON.parse(hullqinBody), game_id: "999" }),
    }, { pageUrl: "https://game.hullqin.cn/ccbs/aigym" }),
    /game identity/,
  );
  assert.throws(
    () => validateAdvisorRequest({
      method: "POST",
      url: "https://zephyrlabs.cloud/api/geminus/health",
      body: inferBody,
    }, { pageUrl }),
    /route/,
  );
});

test("private extension config pins Tencent Cloud and bounds thinking strength", () => {
  assert.deepEqual(normalizeExtensionConfig({}), {
    endpoint: "https://zephyrlabs.cloud/api/geminus/v1/infer",
    token: "",
    enabled: false,
    thinkingStrength: "medium",
  });
  assert.equal(normalizeExtensionConfig({ enabled: true }).enabled, true);
  assert.equal(
    normalizeExtensionConfig({ endpoint: "https://evil.example/infer" }).endpoint,
    "https://zephyrlabs.cloud/api/geminus/v1/infer",
  );
  assert.equal(normalizeExtensionConfig({ thinkingStrength: "max" }).thinkingStrength, "max");
  assert.equal(normalizeExtensionConfig({ thinkingStrength: "unbounded" }).thinkingStrength, "medium");
  assert.equal(normalizeExtensionConfig({ token: "short" }).token, "");
  const token = "A".repeat(40);
  assert.equal(normalizeExtensionConfig({ token }).token, token);
  assert.throws(() => assertExtensionEnabled({ enabled: false }), /disabled/);
  assert.doesNotThrow(() => assertExtensionEnabled({ enabled: true }));
});

test("packaged driver preserves the production observe-only and Studio gate", () => {
  const source = fs.readFileSync(path.join(extensionRoot, "bga-d3-driver.js"), "utf8");
  assert.match(source, /hostname === "studio\.boardgamearena\.com"/);
  assert.match(source, /not_an_explicit_bga_test_surface/);
  assert.match(source, /if \(typeof GM_xmlhttpRequest === "function"\)/);
  assert.doesNotMatch(source, /@require\s+https?:\/\//);
});
