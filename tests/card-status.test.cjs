const test = require("node:test");
const assert = require("node:assert/strict");

const {
  cardCost,
  purchaseStatus,
} = require("../chrome-extension/card-status.js");

test("purchase status reports the missing gems and conservative fastest turns", () => {
  assert.deepEqual(
    purchaseStatus([7, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0]),
    { deficit: 7, turns: 7, canBuy: false, label: "差 7 · 最快 7T" },
  );
});

test("gold pays the largest remaining deficits before turn estimation", () => {
  assert.deepEqual(
    purchaseStatus([3, 3, 1, 0, 0], [1, 0, 0, 0, 0, 2], [0, 0, 0, 0, 0]),
    { deficit: 4, turns: 2, canBuy: false, label: "差 4 · 最快 2T" },
  );
});

test("owned bonuses and tokens can make a card immediately affordable", () => {
  assert.deepEqual(
    purchaseStatus([3, 2, 0, 0, 0], [1, 1, 0, 0, 0, 0], [2, 1, 0, 0, 0]),
    { deficit: 0, turns: 0, canBuy: true, label: "可购买 · 0T" },
  );
});

test("Hullqin card catalog exposes all 90 base cards", () => {
  for (let cardId = 0; cardId < 90; cardId += 1) {
    const cost = cardCost(cardId);
    assert.equal(cost.length, 5);
    assert.ok(cost.every((value) => Number.isInteger(value) && value >= 0));
  }
  assert.equal(cardCost(90), null);
});
