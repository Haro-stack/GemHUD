const test = require("node:test");
const assert = require("node:assert/strict");

let driver = {};
try {
  driver = require("../chrome-extension/hullqin-driver.js");
} catch {}

test("remembers only face-up Hullqin reservations and removes them after purchase", () => {
  assert.equal(typeof driver.applyFaceupReservationMemory, "function");
  let memory = new Map();
  memory = driver.applyFaceupReservationMemory(memory, {
    type: 2, playerId: 1, card: 18, cardPos: 2,
  });
  memory = driver.applyFaceupReservationMemory(memory, {
    type: 2, playerId: 1, card: 67, cardPos: 8,
  });
  assert.deepEqual([...memory.get(1)], [17]);
  memory = driver.applyFaceupReservationMemory(memory, {
    type: 4, playerId: 1, card: 18, cardPos: 0,
  });
  assert.deepEqual([...memory.get(1)], []);
});

test("derives a stable Hullqin game id from the room and captured game start", () => {
  assert.equal(typeof driver.hullqinGameId, "function");
  assert.equal(driver.hullqinGameId("aigym", 1786320000123), "aigym:1786320000123");
  assert.throws(() => driver.hullqinGameId("../admin", 1786320000123), /room id/);
});

test("Hullqin suggestion state reveals only our cards and remembered face-up reservations", () => {
  assert.equal(typeof driver.publicStateForSuggestion, "function");
  const state = {
    waitFor: 0,
    waitThrowing: false,
    bankGem: [4, 4, 4, 4, 4, 5],
    bankCard: [[1, 2, 3, 4], [41, 42, 43, 44], [71, 72, 73, 74]],
    bankLeftCardCount: [36, 26, 16],
    bankNoble: [1, 2, 3],
    playerGem: [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]],
    playerCard: [[], []],
    playerBooked: [[17], [26, 70]],
    playerNoble: [[], []],
  };
  const memory = new Map([[1, new Set([26])]]);
  const publicState = driver.publicStateForSuggestion(state, 0, memory);
  assert.deepEqual(publicState.playerBooked[0], [{ tier: 2, visible: false, card_id: 17 }]);
  assert.deepEqual(publicState.playerBooked[1], [
    { tier: 1, visible: true, card_id: 26 },
    { tier: 2, visible: false },
  ]);
});

test("Hullqin session start remains stable through a game and rotates after lobby", () => {
  assert.equal(typeof driver.nextHullqinSession, "function");
  let session = driver.nextHullqinSession(null, { state: 1, gameVersion: 4 }, 1786320000123);
  assert.equal(session.startedAt, 1786320000123);
  session = driver.nextHullqinSession(session, { state: 1, gameVersion: 5 }, 1786320000999);
  assert.equal(session.startedAt, 1786320000123);
  session = driver.nextHullqinSession(session, { state: 0, gameVersion: 5 }, 1786320001000);
  session = driver.nextHullqinSession(session, { state: 1, gameVersion: 1 }, 1786320002000);
  assert.equal(session.startedAt, 1786320002000);
});

test("Hullqin session rotates when a reopened room reports a reset game version", () => {
  const stored = { startedAt: 1786320000123, active: true, lastVersion: 19 };
  const session = driver.nextHullqinSession(stored, { state: 1, gameVersion: 2 }, 1786320003000);
  assert.equal(session.startedAt, 1786320003000);
});
