const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const {
  actionExecutionPlan,
  buildPublicSnapshot,
  createPublicStateTracker,
  executeFrontendAction,
  executionContext,
  isActionLegalForBgaState,
  isD3Response,
  isCloudAdvisorEndpoint,
  cloudInferenceToAdvisorResponse,
  bgaGameId,
  snapshotToCloudState,
  turnFingerprint,
  visibleReservationMemory,
} = require("../chrome-extension/bga-d3-driver.js");

test("binds BGA suggestions to the numeric table id", () => {
  assert.equal(
    bgaGameId("https://boardgamearena.com/9/splendor?table=551097110"),
    "551097110",
  );
  assert.throws(() => bgaGameId("https://boardgamearena.com/9/splendor"), /table id/);
});

test("converts the public BGA snapshot into the Tencent Cloud inference schema", () => {
  const gd = baseGameData();
  const tracker = createPublicStateTracker(gd);
  const snapshot = buildPublicSnapshot(gd, tracker, {
    deckSizes: [36, 26, 16],
    marketNodes: [],
    nobleIds: [],
  });
  const state = snapshotToCloudState(snapshot);
  assert.deepEqual(state.bankCard, [
    [12, 21, 30, 31],
    [47, 55, 57, 66],
    [71, 82, 86, 88],
  ]);
  assert.deepEqual(state.bankLeftCardCount, [36, 26, 16]);
  assert.deepEqual(state.bankGem, [4, 4, 4, 4, 4, 5]);
  assert.deepEqual(state.playerCard, [[], []]);
  assert.deepEqual(state.playerBooked, [[], []]);
  assert.deepEqual(state.playerNoble, [[], []]);
  assert.equal(state.waitFor, 1);
  assert.equal(state.bot_seat, 1);
  assert.equal(state.dino_ply, 0);
});

test("normalizes Tencent Cloud inference into the existing GemHUD decision contract", () => {
  const modelSha = "a".repeat(64);
  const response = cloudInferenceToAdvisorResponse({
    ok: true,
    action: 24,
    model_sha: modelSha,
    thinking_strength: "high",
    candidate_details: [{ action_id: 24, q: 0.125, visits: 700 }],
    quota: { limit: 3, used: 2, remaining: 1 },
  });
  assert.equal(response.engine, "geminus-cloud-d3-v1");
  assert.equal(response.auth_instance, modelSha);
  assert.deepEqual(response.recommendation, {
    action_id: 24,
    label: "reserve_deck",
    value: 0.125,
  });
  assert.equal(isD3Response(response), true);
  assert.equal(isCloudAdvisorEndpoint("https://zephyrlabs.cloud/api/geminus/v1/infer"), true);
  assert.equal(isCloudAdvisorEndpoint("https://evil.example/api/geminus/v1/infer"), false);
  assert.deepEqual(response.quota, { limit: 3, used: 2, remaining: 1 });
});

test("lists only remembered face-up reservations from the public snapshot", () => {
  const memory = visibleReservationMemory({
    viewer_player: 1,
    players: [
      { id: "p1", name: "opponent", reserved: [
        { bga_id: 58, tier: 2, visible: true },
        { bga_id: null, tier: 3, visible: false },
      ] },
      { id: "p2", name: "me", reserved: [{ bga_id: 72, tier: 3, visible: true }] },
    ],
  });
  assert.deepEqual(memory, [
    { player_index: 0, player_id: "p1", player_name: "opponent", card_id: 58, tier: 2 },
    { player_index: 1, player_id: "p2", player_name: "me", card_id: 72, tier: 3 },
  ]);
});

function baseGameData() {
  return {
    carddb: {
      13: { cost: "SEEER", lvl: 1, points: 0, type: 1 },
      22: { cost: "CCS", lvl: 1, points: 0, type: 2 },
      31: { cost: "CSEO", lvl: 1, points: 0, type: 3 },
      32: { cost: "CCC", lvl: 1, points: 0, type: 3 },
      48: { cost: "SSEERRR", lvl: 2, points: 1, type: 1 },
      56: { cost: "CCCCSSO", lvl: 2, points: 2, type: 2 },
      58: { cost: "CCSSSOO", lvl: 2, points: 1, type: 2 },
      67: { cost: "SEEEERR", lvl: 2, points: 2, type: 4 },
      72: { cost: "CCCRRROOOOOO", lvl: 3, points: 4, type: 0 },
      83: { cost: "EEEEE RRR".replace(/\s/g, ""), lvl: 3, points: 5, type: 3 },
      87: { cost: "RRRRRRR", lvl: 3, points: 4, type: 4 },
      89: { cost: "RRRRRRROOO", lvl: 3, points: 5, type: 4 },
    },
    first_player: "p2",
    gamestate: {
      active_player: "p2",
      args: { turn: "1" },
      name: "playerTurn",
      possibleactions: ["reserveCard", "buyCard", "getCoins"],
    },
    market: {
      pool: { C: "4", S: "4", E: "4", R: "4", O: "4", G: "5" },
      row_1: {
        cards: {
          13: { id: "13", type: "13" },
          22: { id: "22", type: "22" },
          31: { id: "31", type: "31" },
          32: { id: "32", type: "32" },
        },
        count: "36",
      },
      row_2: {
        cards: {
          48: { id: "48", type: "48" },
          56: { id: "56", type: "56" },
          58: { id: "58", type: "58" },
          67: { id: "67", type: "67" },
        },
        count: "26",
      },
      row_3: {
        cards: {
          72: { id: "72", type: "72" },
          83: { id: "83", type: "83" },
          87: { id: "87", type: "87" },
          89: { id: "89", type: "89" },
        },
        count: "16",
      },
      nobles: {},
    },
    nobledb: {},
    player_id: "p2",
    playerorder: ["p1", "p2"],
    players: {
      p1: {
        id: "p1",
        cards_played: [],
        coins: { C: "0", S: "0", E: "0", R: "0", O: "0", G: "0" },
        nb_cards_hidden: { 1: 0, 2: 0, 3: 0 },
        nobles_played: [],
        score: "0",
      },
      p2: {
        id: "p2",
        cards_played: [],
        coins: { C: "0", S: "0", E: "0", R: "0", O: "0", G: "0" },
        nb_cards_hidden: { 1: 0, 2: 0, 3: 0 },
        nobles_played: [],
        score: "0",
      },
    },
    roundnumber: "1",
  };
}

test("decodes every base action family into frontend click intent", () => {
  assert.deepEqual(actionExecutionPlan(0), {
    actionId: 0,
    kind: "buy_market",
    mode: "buyCard",
    targets: [{ type: "market", tier: 1, slot: 0 }],
  });
  assert.deepEqual(actionExecutionPlan(20), {
    actionId: 20,
    kind: "reserve_market",
    mode: "reserveCard",
    targets: [{ type: "market", tier: 3, slot: 0 }],
  });
  assert.deepEqual(actionExecutionPlan(30).targets, [
    { type: "token", color: "white", count: 1 },
    { type: "token", color: "blue", count: 1 },
    { type: "token", color: "green", count: 1 },
  ]);
  assert.deepEqual(actionExecutionPlan(59).targets, [
    { type: "token", color: "black", count: 2 },
  ]);
  assert.deepEqual(actionExecutionPlan(63).targets, [
    { type: "return_token", color: "white", count: 1 },
  ]);
  assert.equal(actionExecutionPlan(69).kind, "pass");
  assert.throws(() => actionExecutionPlan(70), /Unsupported/);
});

test("execution is blocked on ordinary BGA tables and allowed only on BGA Studio", () => {
  assert.deepEqual(
    executionContext({
      hostname: "boardgamearena.com",
      search: "",
      bodyText: "Splendor ranked game",
    }),
    { allowed: false, reason: "not_an_explicit_bga_test_surface" },
  );
  assert.deepEqual(
    executionContext({
      hostname: "studio.boardgamearena.com",
      search: "",
      bodyText: "Splendor",
    }),
    { allowed: true, reason: "bga_studio" },
  );
  assert.deepEqual(
    executionContext({
      hostname: "boardgamearena.com",
      search: "?d3test=1",
      bodyText: "Training mode",
    }),
    { allowed: false, reason: "not_an_explicit_bga_test_surface" },
  );
});

test("advisor requests stay on the pinned Tencent Cloud route and D3 actions stay bounded", () => {
  assert.equal(isCloudAdvisorEndpoint("https://zephyrlabs.cloud/api/geminus/v1/infer"), true);
  assert.equal(isCloudAdvisorEndpoint("https://zephyrlabs.cloud/api/geminus/v1/infer/"), true);
  assert.equal(isCloudAdvisorEndpoint("http://zephyrlabs.cloud/api/geminus/v1/infer"), false);
  assert.equal(isCloudAdvisorEndpoint("https://example.com/api/geminus/v1/infer"), false);
  assert.equal(isCloudAdvisorEndpoint("https://zephyrlabs.cloud/api/geminus/other"), false);
  assert.equal(isCloudAdvisorEndpoint("https://zephyrlabs.cloud/api/geminus/v1/infer?next=x"), false);

  const response = (actionId) => ({
    ok: true,
    engine: "geminus-cloud-d3-v1",
    auth_instance: "a".repeat(64),
    recommendation: { action_id: actionId },
  });
  assert.equal(isD3Response(response(0)), true);
  assert.equal(isD3Response(response(69)), true);
  assert.equal(isD3Response(response(70)), false);
  assert.equal(isD3Response(response(-1)), false);
  assert.equal(isD3Response(response("16")), false);
  assert.equal(isD3Response(response("0x10")), false);
  assert.equal(isActionLegalForBgaState(20, ["reserveCard", "buyCard", "getCoins"]), true);
  assert.equal(isActionLegalForBgaState(60, ["reserveCard", "buyCard", "getCoins"]), false);
  assert.equal(isActionLegalForBgaState(60, ["chooseNoble"]), true);
});

test("snapshot uses market.pool and DOM geometry order instead of stale object order", () => {
  const gd = baseGameData();
  const tracker = createPublicStateTracker(gd);
  const marketNodes = [
    { cardId: "22", tier: 1, left: 300 },
    { cardId: "13", tier: 1, left: 100 },
    { cardId: "32", tier: 1, left: 400 },
    { cardId: "31", tier: 1, left: 200 },
  ];
  const snapshot = buildPublicSnapshot(gd, tracker, {
    marketNodes,
    deckSizes: [36, 26, 16],
    nobleIds: [],
  });

  assert.deepEqual(snapshot.bank, [4, 4, 4, 4, 4, 5]);
  assert.deepEqual(snapshot.market[0].map((card) => card.bga_id), ["13", "31", "22", "32"]);
  assert.deepEqual(snapshot.market[0].map((card) => card.slot), [0, 1, 2, 3]);
  assert.equal(snapshot.current_player, 1);
  assert.equal(snapshot.num_players, 2);
  assert.equal(snapshot.supported, true);
});

test("notification tracker applies public coin gaps and advances turn fingerprints", () => {
  const gd = baseGameData();
  const tracker = createPublicStateTracker(gd);
  const before = turnFingerprint(gd, tracker);

  tracker.apply("coins", {
    player_id: "p2",
    gap: { C: 1, S: 1, E: 1, R: 0, O: 0, G: 0 },
  }, { uid: "coins-1" });
  tracker.apply("gameStateChange", {
    active_player: "p1",
    args: { turn: "1" },
    name: "playerTurn",
  }, { uid: "state-2" });

  assert.deepEqual(tracker.players.p2.coins, { C: 1, S: 1, E: 1, R: 0, O: 0, G: 0 });
  assert.deepEqual(tracker.pool, { C: 3, S: 3, E: 3, R: 4, O: 4, G: 5 });
  assert.equal(tracker.ply, 1);
  assert.notEqual(turnFingerprint(gd, tracker), before);

  tracker.apply("coins", {
    player_id: "p2",
    gap: { C: 1, S: 1, E: 1, R: 0, O: 0, G: 0 },
  }, { uid: "coins-1" });
  assert.deepEqual(tracker.players.p2.coins, { C: 1, S: 1, E: 1, R: 0, O: 0, G: 0 });
});

test("viewer-visible and blind reservations are initialized additively", () => {
  const gd = baseGameData();
  gd.players.p2.cards_reserved = [{ id: "13", type: "13" }];
  gd.players.p2.nb_cards_hidden[1] = 1;

  const tracker = createPublicStateTracker(gd);
  assert.equal(tracker.players.p2.reserved.length, 2);
  assert.deepEqual(
    tracker.players.p2.reserved.map((entry) => [entry.card_id, entry.tier]),
    [["13", 1], [null, 1]],
  );
});

test("initial opponent reservation records are redacted even when BGA includes an id", () => {
  const gd = baseGameData();
  gd.players.p1.cards_reserved = [{ id: "13", type: "13" }];

  const tracker = createPublicStateTracker(gd);
  assert.deepEqual(tracker.players.p1.reserved, [{
    card_id: null,
    tier: 1,
    visible: false,
  }]);

  const snapshot = buildPublicSnapshot(gd, tracker, {
    marketNodes: [],
    deckSizes: [36, 26, 16],
    nobleIds: [],
  });
  assert.equal(snapshot.players[0].reserved[0].bga_id, null);
  assert.equal(snapshot.players[0].reserved[0].bonus_color, null);
  assert.deepEqual(snapshot.players[0].reserved[0].cost, [0, 0, 0, 0, 0]);
});

test("cards_hidden reconciliation never stores an opponent reservation id", () => {
  const gd = baseGameData();
  gd.players.p1.nb_cards_hidden[1] = 1;
  gd.cards_hidden = {
    13: { id: "13", type: "13", location_arg: "-p1" },
  };

  const tracker = createPublicStateTracker(gd);
  assert.deepEqual(tracker.players.p1.reserved, [{
    card_id: null,
    tier: 1,
    visible: false,
  }]);
});

test("hidden opponent reservation identities never enter the D3 snapshot", () => {
  const gd = baseGameData();
  const tracker = createPublicStateTracker(gd);
  tracker.players.p1.reserved = [{ card_id: "13", tier: 1, visible: false }];
  const snapshot = buildPublicSnapshot(gd, tracker, {
    marketNodes: [],
    deckSizes: [36, 26, 16],
    nobleIds: [],
  });

  assert.deepEqual(snapshot.players[0].reserved[0], {
    bga_id: null,
    visible: false,
    tier: 1,
    points: 0,
    bonus_color: null,
    cost: [0, 0, 0, 0, 0],
  });
});

test("opponent blind-reserve notifications stay redacted even when they contain card_id", () => {
  const gd = baseGameData();
  const tracker = createPublicStateTracker(gd);
  tracker.apply("reserveCard", {
    player_id: "p1",
    card_id: "13",
    drawpile: 1,
    card: { id: "13", type: "13", location: "draw_1" },
  }, { uid: "blind-reserve-with-id" });

  assert.equal(tracker.players.p1.reserved[0].card_id, null);
  assert.equal(tracker.players.p1.reserved[0].visible, false);
  const snapshot = buildPublicSnapshot(gd, tracker, {
    marketNodes: [],
    deckSizes: [35, 26, 16],
    nobleIds: [],
  });
  assert.equal(snapshot.players[0].reserved[0].bga_id, null);
  assert.equal(snapshot.players[0].reserved[0].visible, false);
});

test("multiple-noble choice exports the eligible public noble slots", () => {
  const gd = baseGameData();
  gd.gamestate.name = "chooseNoble";
  gd.gamestate.possibleactions = ["chooseNoble"];
  gd.nobledb = {
    101: { cost: "", points: 3 },
    102: { cost: "", points: 3 },
  };
  const tracker = createPublicStateTracker(gd);
  const snapshot = buildPublicSnapshot(gd, tracker, {
    marketNodes: [],
    deckSizes: [36, 26, 16],
    nobleIds: ["101", "102"],
  });

  assert.equal(snapshot.stage, 2);
  assert.equal(snapshot.supported, true);
  assert.deepEqual(snapshot.pending_noble_slots, [0, 1]);
});

test("auto execution requires a bounded BGA acknowledgement", () => {
  const source = readFileSync(
    path.resolve(__dirname, "..", "chrome-extension", "bga-d3-driver.js"),
    "utf8",
  );
  assert.match(source, /pendingAckFingerprint/);
  assert.match(source, /BGA acknowledgement timed out/);
  assert.match(source, /}, 15_000\);/);
});

test("frontend executor clicks the visible card, BGA action control, and confirmation", async () => {
  function element(id) {
    return {
      id,
      disabled: false,
      clicks: 0,
      click() { this.clicks += 1; },
      getAttribute() { return null; },
      getBoundingClientRect() { return { width: 80, height: 100, left: 0 }; },
      scrollIntoView() {},
    };
  }

  const cards = [element("card_1"), element("card_2"), element("card_3"), element("card_4")];
  const reserve = element("reserveCard");
  const confirm = element("button_confirm");
  const actionRoot = {
    querySelector(selector) {
      if (selector === "#reserveCard") return reserve;
      if (selector === "#button_confirm") return confirm;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "button, [role='button'], .bgabutton") return [reserve, confirm];
      return [];
    },
  };
  const documentRef = {
    querySelector(selector) {
      if (selector === "#generalactions") return actionRoot;
      return null;
    },
    querySelectorAll(selector) {
      return [];
    },
  };
  const marketNodes = cards.map((node, index) => ({
    cardId: String(index + 1),
    tier: 1,
    left: index * 100,
    node,
  }));

  const result = await executeFrontendAction(14, {
    document: documentRef,
    marketNodes,
    playerId: "p2",
    delay: async () => {},
  });

  assert.equal(result.kind, "reserve_market");
  assert.equal(result.clickedCount, 3);
  assert.equal(cards[2].clicks, 1);
  assert.equal(reserve.clicks, 1);
  assert.equal(confirm.clicks, 1);
});

test("frontend executor ignores page-wide controls outside BGA action containers", async () => {
  function element(id) {
    return {
      id,
      disabled: false,
      clicks: 0,
      click() { this.clicks += 1; },
      getAttribute() { return null; },
      getBoundingClientRect() { return { width: 80, height: 40, left: 0 }; },
      scrollIntoView() {},
    };
  }

  const pass = element("pass");
  const unrelatedConfirm = element("confirm");
  const actionRoot = {
    querySelector(selector) {
      if (selector === "#pass") return pass;
      return null;
    },
    querySelectorAll() {
      return [pass];
    },
  };
  const documentRef = {
    querySelector(selector) {
      if (selector === "#generalactions") return actionRoot;
      if (selector === "#confirm") return unrelatedConfirm;
      return null;
    },
    querySelectorAll() { return []; },
  };

  const result = await executeFrontendAction(69, {
    document: documentRef,
    delay: async () => {},
  });

  assert.equal(result.clickedCount, 1);
  assert.equal(pass.clicks, 1);
  assert.equal(unrelatedConfirm.clicks, 0);
});

test("frontend executor requires the expected reserved card id before clicking", async () => {
  const reserved = {
    id: "card_77",
    disabled: false,
    clicks: 0,
    click() { this.clicks += 1; },
    getAttribute() { return null; },
    getBoundingClientRect() { return { width: 80, height: 100, left: 0 }; },
    scrollIntoView() {},
  };
  const documentRef = {
    querySelector() { return null; },
    querySelectorAll(selector) {
      return selector.includes(".reserved[id^='card_']") ? [reserved] : [];
    },
  };

  await assert.rejects(
    executeFrontendAction(27, {
      document: documentRef,
      playerId: "p2",
      reservedCards: [{ bga_id: "88" }],
      delay: async () => {},
    }),
    /no visible DOM target for reserved/,
  );
  assert.equal(reserved.clicks, 0);
});

test("a missing BGA action control reports partial selection and never confirms", async () => {
  const card = {
    id: "card_13",
    disabled: false,
    clicks: 0,
    click() { this.clicks += 1; },
    getAttribute() { return null; },
    getBoundingClientRect() { return { width: 80, height: 100, left: 0 }; },
    scrollIntoView() {},
  };
  const documentRef = {
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };

  await assert.rejects(
    executeFrontendAction(0, {
      document: documentRef,
      marketNodes: [{ cardId: "13", tier: 1, left: 0, node: card }],
      delay: async () => {},
    }),
    (error) => error.clickedCount === 1 && /no visible BGA action control/.test(error.message),
  );
  assert.equal(card.clicks, 1);
});
