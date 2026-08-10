(function exposeCardStatus(root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GemHudCardStatus = api;
})(typeof window !== "undefined" ? window : globalThis, function createCardStatus() {
  "use strict";

  const BASE_COSTS = [
    [0, 1, 1, 1, 1], [0, 1, 2, 1, 1], [3, 1, 0, 0, 1], [0, 2, 2, 0, 1],
    [0, 2, 0, 0, 2], [0, 0, 0, 2, 1], [0, 3, 0, 0, 0], [0, 0, 4, 0, 0],
    [2, 3, 0, 3, 0], [0, 0, 3, 2, 2], [0, 0, 1, 4, 2], [0, 0, 0, 5, 0],
    [0, 0, 0, 5, 3], [6, 0, 0, 0, 0], [0, 3, 3, 5, 3], [0, 0, 0, 0, 7],
    [3, 0, 0, 3, 6], [3, 0, 0, 0, 7],
  ];

  const CARD_COSTS = (() => {
    const cards = BASE_COSTS.map((cost) => cost.slice());
    let group = BASE_COSTS.map((cost) => cost.slice());
    for (let color = 1; color < 5; color += 1) {
      group = group.map((cost) => [cost[4], cost[0], cost[1], cost[2], cost[3]]);
      cards.push(...group.map((cost) => cost.slice()));
    }
    return cards;
  })();

  function vector(value, length) {
    return Array.from({ length }, (_, index) => Math.max(0, Number(value && value[index]) || 0));
  }

  function purchaseStatus(cost, tokens, bonuses) {
    const wanted = vector(cost, 5);
    const owned = vector(tokens, 6);
    const discounts = vector(bonuses, 5);
    const gaps = wanted.map((amount, color) => Math.max(0, amount - discounts[color] - owned[color]));
    let gold = owned[5];
    while (gold > 0) {
      let largest = -1;
      for (let color = 0; color < gaps.length; color += 1) {
        if (gaps[color] > 0 && (largest < 0 || gaps[color] > gaps[largest])) largest = color;
      }
      if (largest < 0) break;
      gaps[largest] -= 1;
      gold -= 1;
    }
    const deficit = gaps.reduce((sum, amount) => sum + amount, 0);
    const turns = deficit === 0
      ? 0
      : Math.max(Math.ceil(deficit / 3), ...gaps);
    return {
      deficit,
      turns,
      canBuy: deficit === 0,
      label: deficit === 0 ? "可购买 · 0T" : `差 ${deficit} · 最快 ${turns}T`,
    };
  }

  function cardCost(cardId) {
    return Number.isInteger(cardId) && cardId >= 0 && cardId < CARD_COSTS.length
      ? CARD_COSTS[cardId].slice()
      : null;
  }

  function attachBadge(cardNode, status) {
    if (!cardNode || !status) return null;
    let badge = cardNode.querySelector && cardNode.querySelector(":scope > .gemhud-card-status");
    if (!badge) {
      badge = cardNode.ownerDocument.createElement("span");
      badge.className = "gemhud-card-status";
      cardNode.appendChild(badge);
    }
    badge.textContent = status.label;
    badge.dataset.affordable = String(status.canBuy);
    badge.title = status.canBuy
      ? "当前宝石和折扣足够购买"
      : `还差 ${status.deficit} 枚宝石；最快约 ${status.turns}T`;
    return badge;
  }

  function ensureStyles(documentRef) {
    if (!documentRef || documentRef.getElementById("gemhud-card-status-style")) return;
    const style = documentRef.createElement("style");
    style.id = "gemhud-card-status-style";
    style.textContent = `
      .gemhud-card-status{position:absolute;left:50%;bottom:4px;transform:translateX(-50%);z-index:20;box-sizing:border-box;max-width:calc(100% - 8px);padding:3px 6px;border-radius:6px;background:rgba(18,20,28,.92);color:#fff;font:600 11px/1.2 system-ui,sans-serif;white-space:nowrap;pointer-events:none;box-shadow:0 1px 5px #0008}
      .gemhud-card-status[data-affordable="true"]{background:rgba(25,112,65,.94);color:#f2fff7}
    `;
    (documentRef.head || documentRef.documentElement).appendChild(style);
  }

  return { CARD_COSTS, attachBadge, cardCost, ensureStyles, purchaseStatus };
});
