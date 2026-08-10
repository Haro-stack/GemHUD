(function exposeBgaD3Driver(root, factory) {
  "use strict";
  const api = factory(root);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else if (root && root.__GEMHUD_EXTENSION_WAIT_FOR_CONFIG__ === true) {
    let started = false;
    const startOnce = () => {
      if (started) return;
      if (root.__GEMHUD_EXTENSION_ENABLED__ !== true) return;
      started = true;
      api.start();
    };
    root.addEventListener("gemhud-extension-config-ready", startOnce, { once: true });
    root.setTimeout(startOnce, 2000);
  } else if (typeof document !== "undefined" && !document.body) {
    document.addEventListener("DOMContentLoaded", () => api.start(), { once: true });
  } else {
    api.start();
  }
})(
  typeof unsafeWindow !== "undefined"
    ? unsafeWindow
    : (typeof window !== "undefined" ? window : globalThis),
  function createBgaD3Driver(root) {
    "use strict";

    const VERSION = "0.4.1";
    const DEFAULT_ENDPOINT = "https://zephyrlabs.cloud/api/geminus/v1/infer";
    const STORAGE_TOKEN = "geminus.bgaD3.authToken";
    const STORAGE_STRENGTH = "geminus.bgaD3.thinkingStrength";
    const THINKING_STRENGTHS = new Set(["low", "medium", "high", "max"]);
    const UNLOCK_PHRASE = "D3 TEST";
    const COLOR_NAMES = ["white", "blue", "green", "red", "black"];
    const TOKEN_NAMES = COLOR_NAMES.concat(["gold"]);
    const COLOR_CODES = ["C", "S", "E", "R", "O", "G"];
    const BGA_TYPE_COLORS = {
      0: "white",
      1: "blue",
      2: "green",
      3: "red",
      4: "black",
    };
    const COST_CODE_TO_INDEX = { C: 0, S: 1, E: 2, R: 3, O: 4, G: 5 };
    const TWO_COLOR_COMBOS = [
      ["white", "blue"],
      ["white", "green"],
      ["white", "red"],
      ["white", "black"],
      ["blue", "green"],
      ["blue", "red"],
      ["blue", "black"],
      ["green", "red"],
      ["green", "black"],
      ["red", "black"],
    ];
    const THREE_COLOR_COMBOS = [
      ["white", "blue", "green"],
      ["white", "blue", "red"],
      ["white", "blue", "black"],
      ["white", "green", "red"],
      ["white", "green", "black"],
      ["white", "red", "black"],
      ["blue", "green", "red"],
      ["blue", "green", "black"],
      ["blue", "red", "black"],
      ["green", "red", "black"],
    ];

    function toInt(value, fallback = 0) {
      if (typeof value === "boolean") return fallback;
      const parsed = Number.parseInt(String(value == null ? "" : value), 10);
      return Number.isFinite(parsed) ? parsed : fallback;
    }

    function objectValues(value) {
      if (Array.isArray(value)) return value.filter(Boolean);
      if (value && typeof value === "object") return Object.values(value).filter(Boolean);
      return [];
    }

    function clone(value) {
      if (value == null) return value;
      return JSON.parse(JSON.stringify(value));
    }

    function countCostLetters(raw, includeGold = false) {
      const size = includeGold ? 6 : 5;
      const result = Array.from({ length: size }, () => 0);
      for (const letter of String(raw || "").toUpperCase()) {
        const index = COST_CODE_TO_INDEX[letter];
        if (Number.isInteger(index) && index < size) result[index] += 1;
      }
      return result;
    }

    function normalizeCardId(cardLike) {
      if (cardLike == null) return "";
      if (typeof cardLike === "string" || typeof cardLike === "number") {
        return String(cardLike).replace(/^card_/, "");
      }
      return String(
        cardLike.type
        || cardLike.card_id
        || cardLike.cardId
        || cardLike.id
        || "",
      ).replace(/^card_/, "");
    }

    function normalizeTier(raw) {
      const tier = toInt(raw, -1);
      if (tier >= 11 && tier <= 13) return tier - 10;
      return tier >= 1 && tier <= 3 ? tier : null;
    }

    function actionExecutionPlan(actionId) {
      const action = typeof actionId === "number" && Number.isInteger(actionId) ? actionId : -1;
      if (action >= 0 && action <= 11) {
        return {
          actionId: action,
          kind: "buy_market",
          mode: "buyCard",
          targets: [{ type: "market", tier: Math.floor(action / 4) + 1, slot: action % 4 }],
        };
      }
      if (action >= 12 && action <= 23) {
        const offset = action - 12;
        return {
          actionId: action,
          kind: "reserve_market",
          mode: "reserveCard",
          targets: [{ type: "market", tier: Math.floor(offset / 4) + 1, slot: offset % 4 }],
        };
      }
      if (action >= 24 && action <= 26) {
        return {
          actionId: action,
          kind: "reserve_deck",
          mode: "reserveCard",
          targets: [{ type: "deck", tier: action - 23 }],
        };
      }
      if (action >= 27 && action <= 29) {
        return {
          actionId: action,
          kind: "buy_reserved",
          mode: "buyCard",
          targets: [{ type: "reserved", slot: action - 27 }],
        };
      }
      if (action >= 30 && action <= 39) {
        return {
          actionId: action,
          kind: "take_three",
          mode: "getCoins",
          targets: THREE_COLOR_COMBOS[action - 30].map((color) => ({
            type: "token",
            color,
            count: 1,
          })),
        };
      }
      if (action >= 40 && action <= 49) {
        return {
          actionId: action,
          kind: "take_two_distinct",
          mode: "getCoins",
          targets: TWO_COLOR_COMBOS[action - 40].map((color) => ({
            type: "token",
            color,
            count: 1,
          })),
        };
      }
      if (action >= 50 && action <= 54) {
        return {
          actionId: action,
          kind: "take_one",
          mode: "getCoins",
          targets: [{ type: "token", color: COLOR_NAMES[action - 50], count: 1 }],
        };
      }
      if (action >= 55 && action <= 59) {
        return {
          actionId: action,
          kind: "take_two_same",
          mode: "getCoins",
          targets: [{ type: "token", color: COLOR_NAMES[action - 55], count: 2 }],
        };
      }
      if (action >= 60 && action <= 62) {
        return {
          actionId: action,
          kind: "choose_noble",
          mode: "chooseNoble",
          targets: [{ type: "noble", slot: action - 60 }],
        };
      }
      if (action >= 63 && action <= 68) {
        return {
          actionId: action,
          kind: "return_token",
          mode: "discard",
          targets: [{
            type: "return_token",
            color: TOKEN_NAMES[action - 63],
            count: 1,
          }],
        };
      }
      if (action === 69) {
        return {
          actionId: action,
          kind: "pass",
          mode: "pass",
          targets: [],
        };
      }
      throw new Error(`Unsupported base Splendor action id: ${actionId}`);
    }

    function isActionLegalForBgaState(actionId, possibleActions) {
      if (!Array.isArray(possibleActions)) return false;
      return possibleActions.map(String).includes(actionExecutionPlan(actionId).mode);
    }

    function executionContext(input) {
      const hostname = String(input && input.hostname || "").toLowerCase();
      if (hostname === "studio.boardgamearena.com") {
        return { allowed: true, reason: "bga_studio" };
      }
      return { allowed: false, reason: "not_an_explicit_bga_test_surface" };
    }

    function initialPlayerState(player) {
      const source = player || {};
      const coins = {};
      COLOR_CODES.forEach((code) => {
        coins[code] = Math.max(0, toInt(source.coins && source.coins[code], 0));
      });
      return {
        id: String(source.id || ""),
        name: String(source.name || source.player_name || source.id || ""),
        score: Math.max(0, toInt(source.score, 0)),
        coins,
        cards_played: objectValues(source.cards_played).map(normalizeCardId).filter(Boolean),
        nobles_played: objectValues(source.nobles_played).map(normalizeCardId).filter(Boolean),
        reserved: [],
        hidden_by_tier: {
          1: Math.max(0, toInt(source.nb_cards_hidden && source.nb_cards_hidden[1], 0)),
          2: Math.max(0, toInt(source.nb_cards_hidden && source.nb_cards_hidden[2], 0)),
          3: Math.max(0, toInt(source.nb_cards_hidden && source.nb_cards_hidden[3], 0)),
        },
      };
    }

    function initializeReservations(gd, order, players) {
      const viewerId = String(
        root.player_id
        || root.gameui && root.gameui.player_id
        || gd && (gd.player_id || gd.viewer_id)
        || "",
      );
      order.forEach((id) => {
        const source = gd && gd.players && gd.players[id] || {};
        const player = players[id];
        const visible = objectValues(source.cards_reserved || source.reserved || source.cards_stock);
        visible.slice(0, 3).forEach((entry) => {
          const cardId = normalizeCardId(entry);
          const tier = cardTierFromRecord(gd, cardId, 1);
          const isViewer = id === viewerId;
          player.reserved.push({
            card_id: isViewer ? cardId || null : null,
            tier,
            visible: isViewer && Boolean(cardId),
          });
        });
        for (let tier = 1; tier <= 3 && player.reserved.length < 3; tier += 1) {
          const hiddenAtTier = Math.max(0, toInt(player.hidden_by_tier[tier], 0));
          for (let count = 0; count < hiddenAtTier && player.reserved.length < 3; count += 1) {
            player.reserved.push({ card_id: null, tier, visible: false });
          }
        }
      });

      objectValues(gd && gd.cards_hidden).forEach((entry) => {
        const cardId = normalizeCardId(entry);
        if (!cardId) return;
        const locationArg = String(entry && entry.location_arg || "");
        const ownerId = locationArg.replace(/^-/, "");
        const owner = players[ownerId] || players[viewerId];
        if (!owner) return;
        const tier = cardTierFromRecord(gd, cardId, 1);
        let target = owner.reserved.find((reservation) => !reservation.card_id && reservation.tier === tier);
        if (!target && owner.reserved.length < 3) {
          target = { card_id: null, tier, visible: false };
          owner.reserved.push(target);
        }
        if (target) {
          const isViewer = ownerId === viewerId;
          target.card_id = isViewer ? cardId : null;
          target.visible = isViewer;
        }
      });
    }

    function notificationKey(type, args, meta) {
      const explicit = meta && (meta.uid || meta.lock_uuid || meta.id);
      if (explicit) return `${type}:${explicit}`;
      const hash = meta && meta.h || args && args.h;
      if (hash) return `${type}:h:${hash}`;
      return "";
    }

    function cardTierFromRecord(gd, cardId, fallback = null) {
      const record = gd && gd.carddb && gd.carddb[String(cardId)];
      return normalizeTier(record && (record.lvl || record.level || record.tier)) || fallback;
    }

    function removeReservedCard(player, cardId) {
      if (!player || !Array.isArray(player.reserved)) return;
      const normalized = String(cardId || "");
      let index = player.reserved.findIndex((entry) => String(entry.card_id || "") === normalized);
      if (index < 0) index = player.reserved.findIndex((entry) => !entry.card_id);
      if (index >= 0) player.reserved.splice(index, 1);
    }

    function createPublicStateTracker(gameData) {
      const gd = gameData || {};
      const order = (Array.isArray(gd.playerorder) ? gd.playerorder : Object.keys(gd.players || {}))
        .map(String);
      const players = {};
      order.forEach((id) => {
        players[id] = initialPlayerState(gd.players && gd.players[id]);
        players[id].id = id;
      });
      initializeReservations(gd, order, players);
      const poolSource = gd.market && gd.market.pool || gd.pool || {};
      const pool = {};
      COLOR_CODES.forEach((code) => {
        pool[code] = Math.max(0, toInt(poolSource[code], code === "G" ? 5 : 4));
      });
      const activePlayer = String(
        gd.gamestate && gd.gamestate.active_player
        || gd.active_player
        || order[0]
        || "",
      );
      const firstPlayer = String(gd.first_player || order[0] || "");
      const round = Math.max(
        1,
        toInt(gd.roundnumber, toInt(gd.gamestate && gd.gamestate.args && gd.gamestate.args.turn, 1)),
      );
      const firstIndex = Math.max(0, order.indexOf(firstPlayer));
      const activeIndex = Math.max(0, order.indexOf(activePlayer));
      const initialPly = order.length
        ? (round - 1) * order.length + (activeIndex - firstIndex + order.length) % order.length
        : 0;
      const tracker = {
        order,
        players,
        pool,
        deckSizes: [1, 2, 3].map((tier) => (
          Math.max(0, toInt(gd.market && gd.market[`row_${tier}`] && gd.market[`row_${tier}`].count, 0))
        )),
        availableNobles: objectValues(gd.market && gd.market.nobles || gd.nobles)
          .map(normalizeCardId)
          .filter(Boolean),
        activePlayer,
        gamestateName: String(gd.gamestate && gd.gamestate.name || ""),
        gamestateId: toInt(gd.gamestate && gd.gamestate.id, 0),
        possibleActions: Array.isArray(gd.gamestate && gd.gamestate.possibleactions)
          ? gd.gamestate.possibleactions.map(String)
          : [],
        turn: Math.max(1, toInt(gd.gamestate && gd.gamestate.args && gd.gamestate.args.turn, 1)),
        ply: initialPly,
        seenNotifications: new Set(),
        apply(type, args, meta = {}) {
          const payload = args && typeof args === "object" ? args : {};
          const key = notificationKey(type, payload, meta);
          if (key && this.seenNotifications.has(key)) return false;
          if (key) {
            this.seenNotifications.add(key);
            if (this.seenNotifications.size > 1000) {
              this.seenNotifications = new Set(Array.from(this.seenNotifications).slice(-500));
            }
          }

          if (type === "coins") {
            const id = String(payload.player_id || "");
            const player = this.players[id];
            if (!player) return false;
            COLOR_CODES.forEach((code) => {
              const delta = toInt(payload.gap && payload.gap[code], 0);
              player.coins[code] = Math.max(0, toInt(player.coins[code], 0) + delta);
              this.pool[code] = Math.max(0, toInt(this.pool[code], 0) - delta);
            });
          } else if (type === "updateScore") {
            const id = String(payload.player_id || "");
            if (this.players[id]) this.players[id].score = Math.max(0, toInt(payload.score, 0));
          } else if (type === "buyCard") {
            const id = String(payload.player_id || "");
            const player = this.players[id];
            const cardId = normalizeCardId(payload.card || payload.card_id);
            if (player && cardId) {
              if (!player.cards_played.includes(cardId)) player.cards_played.push(cardId);
              const location = String(payload.card && payload.card.location || "");
              const wasReserved = player.reserved.some((entry) => String(entry.card_id || "") === cardId);
              if (wasReserved || /hand|reserve/i.test(location)) removeReservedCard(player, cardId);
            }
          } else if (type === "reserveCard") {
            const id = String(payload.player_id || "");
            const player = this.players[id];
            if (player) {
              const cardId = normalizeCardId(payload.card || payload.card_id);
              const drawpile = toInt(payload.drawpile, 0);
              const location = String(payload.card && payload.card.location || "");
              const tier = cardTierFromRecord(
                gd,
                cardId,
                drawpile || toInt((location.match(/(?:draw|market)_([123])/) || [])[1], 1),
              );
              const viewerId = String(root.player_id || root.gameui && root.gameui.player_id || "");
              const publicFaceup = drawpile === 0 && /market/i.test(location);
              const canSeeCard = Boolean(cardId) && (publicFaceup || id === viewerId);
              const safeCardId = canSeeCard ? cardId : null;
              const existing = safeCardId
                ? player.reserved.find((entry) => String(entry.card_id || "") === safeCardId)
                : null;
              if (!existing) {
                const unknown = player.reserved.find((entry) => (
                  !entry.card_id && entry.tier === tier
                ));
                if (unknown) {
                  unknown.card_id = safeCardId;
                  unknown.visible = canSeeCard;
                } else if (player.reserved.length < 3) {
                  player.reserved.push({
                    card_id: safeCardId,
                    tier: tier || 1,
                    visible: canSeeCard,
                  });
                }
              }
              if (drawpile >= 1 && drawpile <= 3) {
                this.deckSizes[drawpile - 1] = Math.max(0, this.deckSizes[drawpile - 1] - 1);
              }
            }
          } else if (type === "revealCard") {
            const cardId = normalizeCardId(payload.card || payload.card_id);
            const location = String(payload.card && payload.card.location || payload.location || "");
            const tier = cardTierFromRecord(
              gd,
              cardId,
              toInt((location.match(/(?:draw|market)_([123])/) || [])[1], 0),
            );
            if (tier >= 1 && tier <= 3) {
              this.deckSizes[tier - 1] = Math.max(0, this.deckSizes[tier - 1] - 1);
            }
          } else if (/^(?:gainNoble|getNoble|takeNoble|claimNoble)$/.test(type)) {
            const id = String(payload.player_id || "");
            const player = this.players[id];
            const nobleId = normalizeCardId(payload.noble || payload.card || payload.noble_id);
            if (player && nobleId && !player.nobles_played.includes(nobleId)) {
              player.nobles_played.push(nobleId);
            }
            if (nobleId) this.availableNobles = this.availableNobles.filter((entry) => entry !== nobleId);
          } else if (type === "gameStateChange") {
            const nextActive = String(payload.active_player || this.activePlayer || "");
            if (nextActive && this.activePlayer && nextActive !== this.activePlayer) this.ply += 1;
            this.activePlayer = nextActive;
            this.turn = Math.max(this.turn, toInt(payload.args && payload.args.turn, this.turn));
            if (payload.name) this.gamestateName = String(payload.name);
            this.gamestateId = toInt(payload.id, this.gamestateId);
            if (Array.isArray(payload.possibleactions)) {
              this.possibleActions = payload.possibleactions.map(String);
            }
          }
          return true;
        },
      };
      return tracker;
    }

    function playerOrder(gd, tracker) {
      const order = tracker && Array.isArray(tracker.order) && tracker.order.length
        ? tracker.order
        : (Array.isArray(gd && gd.playerorder) ? gd.playerorder.map(String) : []);
      return order.filter((id) => gd && gd.players && gd.players[id] || tracker && tracker.players[id]);
    }

    function expansionWarnings(gd) {
      const warnings = [];
      const hasOrient = [1, 2, 3].some((tier) => (
        objectValues(gd && gd.market && gd.market[`orient_row_${tier}`] && gd.market[`orient_row_${tier}`].cards).length
        || objectValues(gd && gd[`orient_row_${tier}`] && gd[`orient_row_${tier}`].cards).length
      ));
      if (hasOrient) warnings.push("Orient is active; the pinned D3 base model is not compatible.");
      if (objectValues(gd && gd.market && gd.market.cities || gd && gd.cities).length) {
        warnings.push("Cities is active; the pinned D3 base model is not compatible.");
      }
      if (objectValues(gd && gd.market && gd.market.tradings || gd && gd.tradings).length) {
        warnings.push("Trading Posts is active; the pinned D3 base model is not compatible.");
      }
      const strongholds = gd && (gd.strongholds || gd.market && gd.market.strongholds);
      if (strongholds && Object.keys(strongholds).length) {
        warnings.push("Strongholds is active; the pinned D3 base model is not compatible.");
      }
      return warnings;
    }

    function normalizedCard(gd, cardId, tier, slot) {
      const id = String(cardId || "");
      const record = gd && gd.carddb && (gd.carddb[id] || gd.carddb[toInt(id, -1)]);
      if (!record) return null;
      const normalizedTier = normalizeTier(record.lvl || record.level || record.tier) || tier;
      const bonusColor = BGA_TYPE_COLORS[toInt(record.type, -1)] || null;
      if (!normalizedTier || !bonusColor) return null;
      return {
        tier: normalizedTier - 1,
        slot,
        bga_id: id,
        client_id: `bga-card-${id}`,
        action_ids: {
          buy: (normalizedTier - 1) * 4 + slot,
          reserve: 12 + (normalizedTier - 1) * 4 + slot,
        },
        points: Math.max(0, toInt(record.points, 0)),
        bonus_color: bonusColor,
        cost: countCostLetters(record.cost),
      };
    }

    function marketCardsForTier(gd, tier, domState) {
      const fromDom = (domState && Array.isArray(domState.marketNodes) ? domState.marketNodes : [])
        .filter((entry) => toInt(entry.tier, 0) === tier)
        .sort((left, right) => (
          Number(left.left || 0) - Number(right.left || 0)
          || String(left.cardId || "").localeCompare(String(right.cardId || ""), undefined, { numeric: true })
        ));
      const ids = fromDom.length
        ? fromDom.map((entry) => String(entry.cardId))
        : objectValues(gd && gd.market && gd.market[`row_${tier}`] && gd.market[`row_${tier}`].cards)
          .map(normalizeCardId);
      return ids.slice(0, 4)
        .map((cardId, slot) => normalizedCard(gd, cardId, tier, slot))
        .filter(Boolean);
    }

    function reservedCard(gd, entry) {
      const tier = toInt(entry && entry.tier, 1);
      const cardId = entry && entry.card_id;
      const visible = Boolean(entry && entry.visible);
      if (!cardId || !visible) {
        return {
          bga_id: null,
          visible: false,
          tier,
          points: 0,
          bonus_color: null,
          cost: [0, 0, 0, 0, 0],
        };
      }
      const card = normalizedCard(gd, cardId, tier, 0);
      return {
        bga_id: String(cardId),
        visible: true,
        tier: card ? card.tier + 1 : tier,
        points: card ? card.points : 0,
        bonus_color: card ? card.bonus_color : null,
        cost: card ? card.cost : [0, 0, 0, 0, 0],
      };
    }

    function nobleRecord(gd, nobleId, slot) {
      const id = String(nobleId || "");
      const record = gd && gd.nobledb && (gd.nobledb[id] || gd.nobledb[toInt(id, -1)]);
      if (!record) return null;
      return {
        slot,
        bga_id: id,
        points: Math.max(0, toInt(record.points, 3)),
        requirements: countCostLetters(record.cost),
      };
    }

    function buildPublicSnapshot(gd, tracker, domState = {}) {
      const order = playerOrder(gd, tracker);
      const warnings = expansionWarnings(gd);
      if (order.length !== 2) warnings.push(`Pinned D3 requires exactly 2 players; BGA exposed ${order.length}.`);
      const indexById = new Map(order.map((id, index) => [String(id), index]));
      const activeId = String(tracker && tracker.activePlayer || gd && gd.gamestate && gd.gamestate.active_player || "");
      const firstId = String(gd && gd.first_player || order[0] || "");
      const players = order.map((id, index) => {
        const state = tracker && tracker.players[id] || initialPlayerState(gd && gd.players && gd.players[id]);
        const bonuses = [0, 0, 0, 0, 0];
        (state.cards_played || []).forEach((cardId) => {
          const record = gd && gd.carddb && gd.carddb[String(cardId)];
          const color = toInt(record && record.type, -1);
          if (color >= 0 && color < 5) bonuses[color] += Math.max(1, toInt(record.nbBonus, 1));
        });
        return {
          index,
          bga_id: String(id),
          name: String(state.name || gd && gd.players && gd.players[id] && (gd.players[id].name || gd.players[id].player_name) || id),
          tokens: COLOR_CODES.map((code) => Math.max(0, toInt(state.coins && state.coins[code], 0))),
          bonuses,
          points: Math.max(0, toInt(state.score, 0)),
          cards_count: (state.cards_played || []).length,
          nobles_count: (state.nobles_played || []).length,
          purchased: (state.cards_played || []).map(String),
          noble_ids: (state.nobles_played || []).map(String),
          reserved: (state.reserved || []).slice(0, 3).map((entry) => reservedCard(gd, entry)),
        };
      });
      const current = indexById.has(activeId) ? indexById.get(activeId) : 0;
      const stateName = String(tracker && tracker.gamestateName || gd && gd.gamestate && gd.gamestate.name || "").toLowerCase();
      const stateId = toInt(tracker && tracker.gamestateId, toInt(gd && gd.gamestate && gd.gamestate.id, 0));
      const stage = /discard|return/.test(stateName) || stateId === 40
        ? 1
        : (/noble/.test(stateName) || stateId === 50 ? 2 : 0);
      const activeTokenCount = players[current]
        ? players[current].tokens.reduce((sum, count) => sum + count, 0)
        : 0;
      const market = [1, 2, 3].map((tier) => marketCardsForTier(gd, tier, domState));
      const rawNobleIds = Array.isArray(domState.nobleIds) && domState.nobleIds.length
        ? domState.nobleIds
        : (tracker && tracker.availableNobles || objectValues(gd && gd.market && gd.market.nobles || gd && gd.nobles).map(normalizeCardId));
      const nobles = rawNobleIds
        .map((id, slot) => nobleRecord(gd, id, slot))
        .filter(Boolean)
        .slice(0, order.length + 1);
      const pendingNobleSlots = stage === 2 && players[current]
        ? nobles
          .map((noble, slot) => ({ noble, slot }))
          .filter(({ noble }) => noble.requirements.every(
            (required, color) => players[current].bonuses[color] >= required,
          ))
          .map(({ slot }) => slot)
        : [];
      if (stage === 2 && pendingNobleSlots.length === 0) {
        warnings.push("BGA requested a noble choice, but no eligible visible noble was found.");
      }
      const pool = tracker && tracker.pool || gd && gd.market && gd.market.pool || gd && gd.pool || {};
      const fallbackDecks = tracker && tracker.deckSizes || [0, 0, 0];
      const deckSizes = Array.isArray(domState.deckSizes) && domState.deckSizes.length === 3
        ? domState.deckSizes
        : fallbackDecks;
      market.forEach((row, index) => {
        const deckRemaining = Math.max(0, toInt(deckSizes[index], 0));
        if (row.length > 4 || row.length < 4 && deckRemaining > 0) {
          warnings.push(`Market tier ${index + 1} has ${row.length} visible cards with ${deckRemaining} still in the deck.`);
        }
      });
      return {
        schema: "gemhud-splendor-public-snapshot-v1",
        supported: warnings.length === 0,
        warnings,
        game_id: "splendor_2p",
        num_players: order.length,
        current_player: current,
        viewer_player: indexById.has(currentPlayerId()) ? indexById.get(currentPlayerId()) : current,
        first_player: indexById.has(firstId) ? indexById.get(firstId) : 0,
        plies: Math.max(0, toInt(tracker && tracker.ply, 0)),
        stage,
        pending_returns: stage === 1 ? Math.max(0, activeTokenCount - 10) : 0,
        pending_noble_slots: pendingNobleSlots,
        bank: COLOR_CODES.map((code) => Math.max(0, toInt(pool[code], 0))),
        players,
        market,
        deck_sizes: deckSizes.map((value) => Math.max(0, toInt(value, 0))),
        nobles,
      };
    }

    function platformCardId(value, field = "card") {
      const id = toInt(value, 0);
      if (id < 1 || id > 90) throw new Error(`${field} is outside the base BGA card catalogue`);
      return id - 1;
    }

    function platformNobleId(value, field = "noble") {
      const id = toInt(value, 0);
      if (id < 1 || id > 10) throw new Error(`${field} is outside the base BGA noble catalogue`);
      return id - 1;
    }

    function snapshotToCloudState(snapshot) {
      if (!snapshot || snapshot.schema !== "gemhud-splendor-public-snapshot-v1") {
        throw new Error("unsupported GemHUD snapshot schema");
      }
      if (!snapshot.supported || snapshot.num_players !== 2) {
        throw new Error("cloud inference requires a supported two-player base-Splendor snapshot");
      }
      const botSeat = toInt(snapshot.viewer_player, -1);
      if (botSeat < 0 || botSeat >= 2) throw new Error("snapshot viewer player is missing");
      const bankCard = snapshot.market.map((row, tier) => {
        if (!Array.isArray(row) || row.length !== 4) {
          throw new Error(`market tier ${tier + 1} must expose four fixed slots`);
        }
        return row.map((card, slot) => platformCardId(card && card.bga_id, `market[${tier}][${slot}]`));
      });
      const playerBooked = snapshot.players.map((player, playerIndex) => (
        (player.reserved || []).map((card, slot) => {
          const tier = toInt(card && card.tier, 0) - 1;
          if (tier < 0 || tier > 2) throw new Error(`reserved tier is invalid at player ${playerIndex} slot ${slot}`);
          const visible = Boolean(card && card.visible && card.bga_id);
          if (playerIndex === botSeat && !visible) {
            throw new Error(`viewer reservation identity is missing at slot ${slot}`);
          }
          const reservation = { tier, visible };
          if (visible) reservation.card_id = platformCardId(card.bga_id, `reserved[${playerIndex}][${slot}]`);
          return reservation;
        })
      ));
      return {
        schema: "geminus-hullqin-public-state-v1",
        waitFor: toInt(snapshot.current_player, 0),
        waitThrowing: toInt(snapshot.stage, 0) === 1,
        bankGem: snapshot.bank.map((value) => Math.max(0, toInt(value, 0))),
        bankCard,
        bankLeftCardCount: snapshot.deck_sizes.map((value) => Math.max(0, toInt(value, 0))),
        bankNoble: snapshot.nobles.map((noble, index) => platformNobleId(noble.bga_id, `bankNoble[${index}]`)),
        playerGem: snapshot.players.map((player) => player.tokens.map((value) => Math.max(0, toInt(value, 0)))),
        playerCard: snapshot.players.map((player, playerIndex) => (
          player.purchased.map((id, index) => platformCardId(id, `playerCard[${playerIndex}][${index}]`))
        )),
        playerBooked,
        playerNoble: snapshot.players.map((player, playerIndex) => (
          player.noble_ids.map((id, index) => platformNobleId(id, `playerNoble[${playerIndex}][${index}]`))
        )),
        bot_seat: botSeat,
        game_version: Math.max(0, toInt(snapshot.plies, 0)),
        game_epoch: 0,
        dino_ply: Math.max(0, toInt(snapshot.plies, 0)),
      };
    }

    function bgaGameId(value) {
      let parsed;
      try {
        parsed = new URL(String(value || ""), "https://boardgamearena.com/");
      } catch {
        throw new Error("BGA table id is missing");
      }
      const tableId = String(parsed.searchParams.get("table") || "");
      if (!/^[1-9][0-9]{0,17}$/.test(tableId)) throw new Error("BGA table id is missing or invalid");
      return tableId;
    }

    function visibleReservationMemory(snapshot) {
      if (!snapshot || !Array.isArray(snapshot.players)) return [];
      return snapshot.players.flatMap((player, playerIndex) => (
        (Array.isArray(player.reserved) ? player.reserved : []).flatMap((card) => {
          const cardId = toInt(card && card.bga_id, 0);
          const tier = toInt(card && card.tier, 0);
          if (!card || card.visible !== true || cardId < 1 || tier < 1 || tier > 3) return [];
          return [{
            player_index: playerIndex,
            player_id: String(player.bga_id || player.id || ""),
            player_name: String(player.name || player.bga_id || player.id || `P${playerIndex + 1}`),
            card_id: cardId,
            tier,
          }];
        })
      ));
    }

    function turnFingerprint(gd, tracker, snapshot = null) {
      const active = String(tracker && tracker.activePlayer || gd && gd.gamestate && gd.gamestate.active_player || "");
      const turn = toInt(tracker && tracker.turn, toInt(gd && gd.gamestate && gd.gamestate.args && gd.gamestate.args.turn, 0));
      const ply = toInt(tracker && tracker.ply, 0);
      if (!snapshot) return `${active}|${turn}|${ply}`;
      return JSON.stringify({
        active,
        turn,
        ply,
        stage: snapshot.stage,
        pending_returns: snapshot.pending_returns,
        pending_noble_slots: snapshot.pending_noble_slots,
        bank: snapshot.bank,
        players: snapshot.players.map((player) => ({
          tokens: player.tokens,
          bonuses: player.bonuses,
          points: player.points,
          cards_count: player.cards_count,
          nobles_count: player.nobles_count,
          reserved: player.reserved.map((card) => [card.bga_id, card.tier, card.visible]),
        })),
        market: snapshot.market.map((row) => row.map((card) => card.bga_id)),
        deck_sizes: snapshot.deck_sizes,
        nobles: snapshot.nobles.map((noble) => noble.bga_id),
      });
    }

    function isVisible(element) {
      if (!element || element.disabled || element.getAttribute && element.getAttribute("aria-disabled") === "true") {
        return false;
      }
      if (typeof element.getBoundingClientRect !== "function") return true;
      const rect = element.getBoundingClientRect();
      const style = root.getComputedStyle ? root.getComputedStyle(element) : null;
      return rect.width > 0
        && rect.height > 0
        && (!style || style.display !== "none" && style.visibility !== "hidden");
    }

    function tierForCardNode(node, gd) {
      const row = node && node.closest && node.closest("[id^='row_']");
      const match = row && String(row.id || "").match(/^row_([123])$/);
      if (match) return toInt(match[1], 0);
      return cardTierFromRecord(gd, normalizeCardId(node && node.id), 0);
    }

    function collectMarketNodes(documentRef, gd) {
      if (!documentRef || typeof documentRef.querySelectorAll !== "function") return [];
      const nodes = Array.from(documentRef.querySelectorAll(".spl_card[id^='card_']"));
      const seen = new Set();
      const result = [];
      nodes.forEach((node) => {
        const cardId = normalizeCardId(node.id);
        const tier = tierForCardNode(node, gd);
        if (!cardId || !tier || seen.has(cardId) || !isVisible(node)) return;
        if (node.closest && !node.closest("[id^='row_']")) return;
        seen.add(cardId);
        const rect = node.getBoundingClientRect();
        result.push({ cardId, tier, left: rect.left, node });
      });
      return result;
    }

    function numericText(element) {
      if (!element) return null;
      const candidates = [
        element.getAttribute && element.getAttribute("data-count"),
        element.dataset && element.dataset.count,
        element.textContent,
      ];
      for (const value of candidates) {
        const match = String(value == null ? "" : value).match(/\d+/);
        if (match) return toInt(match[0], null);
      }
      return null;
    }

    function readDeckSizes(documentRef, tracker) {
      const result = [];
      for (let tier = 1; tier <= 3; tier += 1) {
        const selectors = [
          `#drawpile${tier}_counter`,
          `#drawpile${tier}-counter`,
          `#drawpile${tier} .spl_card_count`,
          `#row_${tier} .spl_card_count`,
          `[data-deck-tier="${tier}"][data-count]`,
        ];
        let count = null;
        for (const selector of selectors) {
          const node = documentRef && documentRef.querySelector && documentRef.querySelector(selector);
          count = numericText(node);
          if (count != null) break;
        }
        result.push(count == null ? toInt(tracker && tracker.deckSizes[tier - 1], 0) : count);
      }
      return result;
    }

    function collectNobleIds(documentRef, gd) {
      if (!documentRef || typeof documentRef.querySelectorAll !== "function") return [];
      const selectors = [
        "#market [id^='noble_']",
        "#market .spl_noble[id]",
        "#nobles [id^='noble_']",
        "#nobles .spl_noble[id]",
        "#noble_market [id^='noble_']",
        "#noble_market .spl_noble[id]",
        "#game_play_area > [id^='noble_']",
        "#game_play_area > .spl_noble[id]",
      ].join(", ");
      const ids = Array.from(documentRef.querySelectorAll(selectors))
        .filter(isVisible)
        .map((node) => ({
          id: normalizeCardId(String(node.id || "").replace(/^noble_/, "")),
          left: node.getBoundingClientRect().left,
        }))
        .filter((entry) => entry.id && gd && gd.nobledb && gd.nobledb[entry.id])
        .sort((a, b) => a.left - b.left)
        .map((entry) => entry.id);
      return Array.from(new Set(ids));
    }

    function collectDomState(documentRef, gd, tracker) {
      return {
        marketNodes: collectMarketNodes(documentRef, gd),
        deckSizes: readDeckSizes(documentRef, tracker),
        nobleIds: collectNobleIds(documentRef, gd),
      };
    }

    function renderPurchaseStatuses(snapshot, domState, documentRef = document) {
      const helper = root.GemHudCardStatus;
      const player = snapshot && snapshot.players && snapshot.players[snapshot.viewer_player];
      if (!helper || !player || !domState || !Array.isArray(domState.marketNodes)) return 0;
      helper.ensureStyles(documentRef);
      let rendered = 0;
      [1, 2, 3].forEach((tier) => {
        const nodes = domState.marketNodes
          .filter((entry) => toInt(entry.tier, 0) === tier)
          .sort((left, right) => Number(left.left || 0) - Number(right.left || 0));
        const cards = snapshot.market[tier - 1] || [];
        nodes.forEach((entry, slot) => {
          const card = cards[slot];
          if (!entry.node || !card) return;
          helper.attachBadge(entry.node, helper.purchaseStatus(card.cost, player.tokens, player.bonuses));
          rendered += 1;
        });
      });
      return rendered;
    }

    function payloadCards(snapshot) {
      return snapshot.market.flat().map((card) => ({
        client_id: card.client_id,
        source: "gamedatas+dom",
        location: "market",
        card_id: card.bga_id,
        tier: card.tier + 1,
        points: card.points,
        bonus_color: card.bonus_color,
        cost: Object.fromEntries(COLOR_NAMES.map((color, index) => [color, card.cost[index]])),
        market_index: card.action_ids.buy,
        tier_index: card.tier,
        slot_index: card.slot,
        buy_action_id: card.action_ids.buy,
        reserve_action_id: card.action_ids.reserve,
        bga_carddb_found: true,
      }));
    }

    function requestJson(url, options = {}) {
      return new Promise((resolve, reject) => {
        const timeoutMs = Math.max(1000, toInt(options.timeoutMs, 160000));
        let settled = false;
        const finish = (fn, value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          fn(value);
        };
        const timer = setTimeout(() => finish(reject, new Error("request timed out")), timeoutMs);
        const method = options.method || "GET";
        const body = options.body == null ? null : JSON.stringify(options.body);
        const headers = { ...(options.headers || {}) };
        if (body) headers["Content-Type"] = "application/json";
        if (typeof GM_xmlhttpRequest === "function") {
          GM_xmlhttpRequest({
            method,
            url,
            data: body,
            headers,
            timeout: timeoutMs - 500,
            onload: (response) => {
              try {
                const parsed = JSON.parse(response.responseText || "{}");
                if (response.status < 200 || response.status >= 300) {
                  const detail = parsed && parsed.detail;
                  const requestError = new Error(
                    detail && detail.code === "game_suggestion_limit_reached"
                      ? "本局 3 次 AI 建议已经用完"
                      : String(parsed.error || detail && detail.message || detail || `HTTP ${response.status}`),
                  );
                  if (detail && Number.isInteger(detail.remaining)) requestError.remaining = detail.remaining;
                  finish(reject, requestError);
                  return;
                }
                finish(resolve, parsed);
              } catch (error) {
                finish(reject, new Error(`invalid JSON response: ${error.message}`));
              }
            },
            onerror: () => finish(reject, new Error("cloud inference request failed")),
            onabort: () => finish(reject, new Error("cloud inference request aborted")),
            ontimeout: () => finish(reject, new Error("cloud inference request timed out")),
          });
          return;
        }
        fetch(url, {
          method,
          headers,
          body,
        }).then(async (response) => {
          const parsed = await response.json();
          if (!response.ok) throw new Error(parsed.error || `HTTP ${response.status}`);
          return parsed;
        }).then(
          (value) => finish(resolve, value),
          (error) => finish(reject, error),
        );
      });
    }

    function endpoint() {
      return DEFAULT_ENDPOINT;
    }

    function advisorToken() {
      try {
        const token = typeof GM_getValue === "function"
          ? String(GM_getValue(STORAGE_TOKEN, "") || "")
          : "";
        return /^[A-Za-z0-9_-]{40,}$/.test(token) ? token : "";
      } catch {
        return "";
      }
    }

    function storeAdvisorToken(value) {
      if (typeof GM_setValue !== "function") return;
      GM_setValue(STORAGE_TOKEN, value);
    }

    function authHeaders(token) {
      return token ? { Authorization: `Bearer ${token}` } : {};
    }

    function isCloudAdvisorEndpoint(value) {
      try {
        const parsed = new URL(String(value || ""));
        return parsed.protocol === "https:"
          && parsed.hostname === "zephyrlabs.cloud"
          && parsed.pathname.replace(/\/+$/, "") === "/api/geminus/v1/infer"
          && !parsed.username
          && !parsed.password
          && !parsed.search
          && !parsed.hash;
      } catch {
        return false;
      }
    }

    function healthEndpoint(analyzeEndpoint) {
      if (!isCloudAdvisorEndpoint(analyzeEndpoint)) {
        throw new Error("advisor endpoint must be the pinned Tencent Cloud inference API");
      }
      return "https://zephyrlabs.cloud/api/geminus/health";
    }

    function thinkingStrength() {
      try {
        const value = typeof GM_getValue === "function"
          ? String(GM_getValue(STORAGE_STRENGTH, "medium") || "medium").toLowerCase()
          : "medium";
        return THINKING_STRENGTHS.has(value) ? value : "medium";
      } catch {
        return "medium";
      }
    }

    function storeThinkingStrength(value) {
      if (typeof GM_setValue !== "function" || !THINKING_STRENGTHS.has(value)) return;
      GM_setValue(STORAGE_STRENGTH, value);
    }

    function addStyles() {
      const css = `
        #geminus-bga-d3 {
          position: fixed;
          right: 14px;
          bottom: 14px;
          z-index: 100000;
          width: 320px;
          color: #eef7ff;
          background: rgba(10, 18, 28, .96);
          border: 1px solid rgba(78, 179, 255, .5);
          border-radius: 10px;
          box-shadow: 0 12px 36px rgba(0, 0, 0, .42);
          font: 12px/1.45 Inter, Segoe UI, Arial, sans-serif;
        }
        #geminus-bga-d3 .d3-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 9px 10px;
          border-bottom: 1px solid rgba(78, 179, 255, .22);
          font-weight: 700;
        }
        #geminus-bga-d3 .d3-body { padding: 9px 10px 10px; }
        #geminus-bga-d3 input {
          width: 100%;
          box-sizing: border-box;
          margin-bottom: 7px;
          padding: 5px 7px;
          color: #eef7ff;
          background: rgba(255,255,255,.08);
          border: 1px solid rgba(255,255,255,.18);
          border-radius: 5px;
        }
        #geminus-bga-d3 .d3-actions {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 6px;
          margin: 7px 0;
        }
        #geminus-bga-d3 button {
          padding: 5px 7px;
          color: #eef7ff;
          background: #17476b;
          border: 1px solid #2d78aa;
          border-radius: 5px;
          cursor: pointer;
        }
        #geminus-bga-d3 button:disabled { opacity: .42; cursor: not-allowed; }
        #geminus-bga-d3 .d3-status { color: #9fd6ff; min-height: 34px; }
        #geminus-bga-d3 .d3-decision {
          margin-top: 7px;
          padding: 7px;
          white-space: pre-wrap;
          background: rgba(255,255,255,.06);
          border-radius: 6px;
        }
        #geminus-bga-d3 .d3-note { margin-top: 6px; color: #aebdca; font-size: 11px; }
        #geminus-bga-d3[data-armed="true"] { border-color: #f0b64d; }
      `;
      if (typeof GM_addStyle === "function") GM_addStyle(css);
      else if (typeof document !== "undefined") {
        const style = document.createElement("style");
        style.textContent = css;
        document.head.appendChild(style);
      }
    }

    const ACTION_ROOT_SELECTORS = [
      "#generalactions",
      "#pagemaintitle_wrap",
      "#gameaction_status_wrap",
    ];

    function actionRoots(documentRef) {
      if (!documentRef || !documentRef.querySelectorAll) return [];
      const roots = [];
      ACTION_ROOT_SELECTORS.forEach((selector) => {
        const rootElement = documentRef.querySelector && documentRef.querySelector(selector);
        if (rootElement && !roots.includes(rootElement)) roots.push(rootElement);
      });
      return roots;
    }

    function controlsWithin(actionRoot) {
      if (!actionRoot || !actionRoot.querySelectorAll) return [];
      return Array.from(actionRoot.querySelectorAll("button, [role='button'], .bgabutton"))
        .filter(isVisible);
    }

    function activeActionScope(documentRef) {
      const roots = actionRoots(documentRef);
      for (const actionRoot of roots) {
        const controls = controlsWithin(actionRoot);
        if (controls.length) return { root: actionRoot, controls };
      }
      return { root: null, controls: [] };
    }

    function findModeControl(documentRef, mode) {
      const scope = activeActionScope(documentRef);
      const controls = scope.controls;
      const directSelectors = [
        `#${mode}`,
        `#button_${mode}`,
        `#btn_${mode}`,
        `#action_${mode}`,
        `[data-action="${mode}"]`,
        `[data-bga-action="${mode}"]`,
      ];
      for (const selector of directSelectors) {
        const element = scope.root && scope.root.querySelector && scope.root.querySelector(selector);
        if (isVisible(element) && controls.includes(element)) return { element, root: scope.root };
      }
      return null;
    }

    function findConfirmControl(actionRoot, excluded = new Set()) {
      const controls = controlsWithin(actionRoot);
      const direct = [
        "#button_confirm",
        "#btn_confirm",
        "[data-action='confirm']",
        ".action-button.confirm",
      ];
      for (const selector of direct) {
        const element = actionRoot && actionRoot.querySelector && actionRoot.querySelector(selector);
        if (isVisible(element) && controls.includes(element) && !excluded.has(element)) return element;
      }
      return null;
    }

    function findTokenControl(documentRef, color, returning = false) {
      const code = COLOR_CODES[TOKEN_NAMES.indexOf(color)];
      const names = [color, code, code && code.toLowerCase()].filter(Boolean);
      const exactSelectors = [];
      const attributeSelectors = [];
      names.forEach((name) => {
        exactSelectors.push(
          `#coin_${name}`,
          `#pool_${name}`,
          `#gem_${name}`,
        );
        attributeSelectors.push(
          `[data-color="${name}"]`,
          `[data-coin="${name}"]`,
          `[data-token="${name}"]`,
        );
      });
      if (returning) {
        const playerId = String(root.player_id || root.gameui && root.gameui.player_id || "");
        const playerAreas = [
          `#player_board_inner_${playerId}`,
          `#player_board_${playerId}`,
          `[data-player-id="${playerId}"]`,
        ];
        for (const areaSelector of playerAreas) {
          const playerArea = documentRef && documentRef.querySelector && documentRef.querySelector(areaSelector);
          if (playerArea) {
            for (const selector of exactSelectors.concat(attributeSelectors)) {
              const element = playerArea.querySelector(selector);
              if (isVisible(element)) return element;
            }
          }
        }
        return null;
      }
      for (const selector of exactSelectors) {
        const element = documentRef && documentRef.querySelector && documentRef.querySelector(selector);
        if (isVisible(element)) return element;
      }
      const bankRoots = [
        "#market_pool",
        "#coinpool",
        "#coins",
        "#game_play_area .spl_pool",
      ];
      for (const rootSelector of bankRoots) {
        const bankRoot = documentRef && documentRef.querySelector && documentRef.querySelector(rootSelector);
        if (!bankRoot) continue;
        for (const selector of attributeSelectors) {
          const element = bankRoot.querySelector(selector);
          if (isVisible(element)) return element;
        }
      }
      return null;
    }

    function sortedReservedNodes(documentRef, playerId) {
      if (!documentRef || !documentRef.querySelectorAll) return [];
      const selectors = [
        `#hand_${playerId} .spl_card[id^='card_']`,
        `#player_board_${playerId} .spl_card.hand[id^='card_']`,
        `#player_board_${playerId} .spl_card.reserved[id^='card_']`,
        `[data-player-id="${playerId}"] .spl_card.hand[id^='card_']`,
        `[data-player-id="${playerId}"] .spl_card.reserved[id^='card_']`,
        ".spl_card.hand[id^='card_']",
        ".spl_card.reserved[id^='card_']",
      ];
      const nodes = [];
      selectors.forEach((selector) => {
        Array.from(documentRef.querySelectorAll(selector)).forEach((node) => {
          if (isVisible(node) && !nodes.includes(node)) nodes.push(node);
        });
      });
      return nodes.sort((left, right) => (
        left.getBoundingClientRect().left - right.getBoundingClientRect().left
      ));
    }

    function findDeckControl(documentRef, tier) {
      const selectors = [
        `#drawpile${tier}`,
        `#drawpile_${tier}`,
        `#row_${tier} [id^='drawpile']`,
        `[data-deck-tier="${tier}"]`,
      ];
      for (const selector of selectors) {
        const element = documentRef && documentRef.querySelector && documentRef.querySelector(selector);
        if (isVisible(element)) return element;
      }
      return null;
    }

    function findNobleNodes(documentRef) {
      if (!documentRef || !documentRef.querySelectorAll) return [];
      return Array.from(documentRef.querySelectorAll([
        "#market [id^='noble_']",
        "#market .spl_noble[id]",
        "#nobles [id^='noble_']",
        "#nobles .spl_noble[id]",
        "#noble_market [id^='noble_']",
        "#noble_market .spl_noble[id]",
        "#game_play_area > [id^='noble_']",
        "#game_play_area > .spl_noble[id]",
      ].join(", ")))
        .filter(isVisible)
        .sort((left, right) => left.getBoundingClientRect().left - right.getBoundingClientRect().left);
    }

    function clickElement(element) {
      if (!isVisible(element)) throw new Error("frontend target is missing, hidden, or disabled");
      if (typeof element.scrollIntoView === "function") {
        element.scrollIntoView({ block: "center", inline: "center", behavior: "auto" });
      }
      if (typeof element.click !== "function") throw new Error("frontend target is not clickable");
      element.click();
    }

    function defaultDelay(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }

    function frontendExecutionError(message, clickedCount = 0) {
      const error = new Error(message);
      error.clickedCount = clickedCount;
      return error;
    }

    async function executeFrontendAction(actionId, context = {}) {
      const documentRef = context.document || (typeof document !== "undefined" ? document : null);
      const delay = context.delay || defaultDelay;
      const plan = actionExecutionPlan(actionId);
      const clicked = [];
      const latestMarketNodes = Array.isArray(context.marketNodes) ? context.marketNodes : [];
      const resolvedTargets = [];
      for (const target of plan.targets) {
        let element = null;
        if (target.type === "market") {
          const row = latestMarketNodes
            .filter((entry) => toInt(entry.tier, 0) === target.tier)
            .sort((left, right) => Number(left.left || 0) - Number(right.left || 0));
          element = row[target.slot] && row[target.slot].node;
        } else if (target.type === "deck") {
          element = findDeckControl(documentRef, target.tier);
        } else if (target.type === "reserved") {
          const expected = Array.isArray(context.reservedCards) && context.reservedCards[target.slot];
          const expectedId = normalizeCardId(expected && expected.bga_id);
          if (!expectedId) {
            throw frontendExecutionError(`reserved slot ${target.slot + 1} has no verified public card id`);
          }
          element = sortedReservedNodes(documentRef, context.playerId || root.player_id)
            .find((node) => normalizeCardId(node && node.id) === expectedId);
        } else if (target.type === "noble") {
          element = findNobleNodes(documentRef)[target.slot];
        } else if (target.type === "token" || target.type === "return_token") {
          element = findTokenControl(documentRef, target.color, target.type === "return_token");
        }
        if (!element) throw frontendExecutionError(`no visible DOM target for ${target.type}`);
        const repeats = Math.max(1, toInt(target.count, 1));
        resolvedTargets.push({ element, repeats });
      }
      try {
        for (const target of resolvedTargets) {
          for (let index = 0; index < target.repeats; index += 1) {
            clickElement(target.element);
            clicked.push(target.element);
            await delay(140);
          }
        }
        await delay(180);
        const modeMatch = findModeControl(documentRef, plan.mode);
        if (!modeMatch) {
          throw frontendExecutionError(`no visible BGA action control for ${plan.mode}`, clicked.length);
        }
        if (!clicked.includes(modeMatch.element)) {
          clickElement(modeMatch.element);
          clicked.push(modeMatch.element);
          await delay(180);
        }
        const confirm = findConfirmControl(modeMatch.root, new Set(clicked));
        if (confirm) {
          clickElement(confirm);
          clicked.push(confirm);
        }
      } catch (error) {
        if (!Number.isInteger(error.clickedCount)) error.clickedCount = clicked.length;
        throw error;
      }
      return {
        ok: true,
        actionId: plan.actionId,
        kind: plan.kind,
        clickedCount: clicked.length,
      };
    }

    function isPinnedD3Health(health) {
      return Boolean(
        health
        && health.ok
        && health.service === "geminus-splendor-inference"
        && health.worker && health.worker.ready === true
        && /^[a-f0-9]{64}$/.test(String(health.worker.model_sha || "")),
      );
    }

    function cloudInferenceToAdvisorResponse(result) {
      const actionId = result && result.action;
      if (!result || result.ok !== true || !Number.isInteger(actionId) || actionId < 0 || actionId > 69) {
        throw new Error("Tencent Cloud returned an invalid base-Splendor decision");
      }
      const candidate = Array.isArray(result.candidate_details)
        ? result.candidate_details.find((entry) => entry && entry.action_id === actionId)
        : null;
      return {
        ok: true,
        engine: "geminus-cloud-d3-v1",
        auth_instance: String(result.model_sha || ""),
        model_sha: String(result.model_sha || ""),
        thinking_strength: String(result.thinking_strength || ""),
        recommendation: {
          action_id: actionId,
          label: actionExecutionPlan(actionId).kind,
          value: candidate && Number.isFinite(Number(candidate.q)) ? Number(candidate.q) : null,
        },
        cloud_result: result,
        quota: result.quota && {
          limit: Math.max(0, toInt(result.quota.limit, 0)),
          used: Math.max(0, toInt(result.quota.used, 0)),
          remaining: Math.max(0, toInt(result.quota.remaining, 0)),
        },
      };
    }

    function isD3Response(response) {
      const actionId = response && response.recommendation && response.recommendation.action_id;
      return Boolean(
        response
        && response.ok
        && response.engine === "geminus-cloud-d3-v1"
        && /^[a-f0-9]{64}$/.test(String(response.auth_instance || ""))
        && response.recommendation
        && typeof actionId === "number"
        && Number.isInteger(actionId)
        && actionId >= 0
        && actionId <= 69,
      );
    }

    function isD3ResponseForInstance(response, authInstance) {
      return isD3Response(response)
        && typeof authInstance === "string"
        && authInstance.length === 64
        && response.auth_instance === authInstance;
    }

    function currentGameDatas() {
      return root.g_gamedatas || root.gamedatas || root.gameui && root.gameui.gamedatas || null;
    }

    function currentPlayerId() {
      return String(root.player_id || root.gameui && root.gameui.player_id || "");
    }

    function buildPanel() {
      const panel = document.createElement("section");
      panel.id = "geminus-bga-d3";
      panel.dataset.armed = "false";
      panel.innerHTML = `
        <div class="d3-head">
          <span>Geminus D3 · BGA Test</span>
          <span id="d3-mode">Observe</span>
        </div>
        <div class="d3-body">
          <input id="d3-endpoint" value="${String(endpoint()).replace(/"/g, "&quot;")}" aria-label="D3 advisor endpoint" readonly>
          <select id="d3-strength" aria-label="D3 thinking strength">
            ${["low", "medium", "high", "max"].map((value) => `<option value="${value}"${thinkingStrength() === value ? " selected" : ""}>Thinking: ${value}</option>`).join("")}
          </select>
          <input id="d3-unlock-phrase" value="" autocomplete="off" placeholder="Type D3 TEST before unlocking" aria-label="Execution unlock phrase">
          <div id="d3-status" class="d3-status">Waiting for base Splendor…</div>
          <div id="d3-memory" class="d3-decision">明牌预约记忆\n暂无已观察到的明牌预约</div>
          <div class="d3-actions">
            <button id="d3-analyze" type="button">AI 建议，每局限 3 次</button>
            <button id="d3-unlock" type="button">Unlock test</button>
            <button id="d3-step" type="button" disabled>Execute one</button>
            <button id="d3-auto" type="button" disabled>Auto: Off</button>
          </div>
          <div id="d3-decision" class="d3-decision">No D3 decision yet.</div>
          <div class="d3-note">
            Tencent Cloud inference over HTTPS. Public base-Splendor state only; execution is locked to BGA Studio.
          </div>
        </div>
      `;
      document.body.appendChild(panel);
      return panel;
    }

    function start() {
      if (typeof document === "undefined" || !document.body) return;
      if (document.querySelector("#geminus-bga-d3")) return;
      addStyles();
      const panel = buildPanel();
      const ui = {
        status: panel.querySelector("#d3-status"),
        decision: panel.querySelector("#d3-decision"),
        memory: panel.querySelector("#d3-memory"),
        mode: panel.querySelector("#d3-mode"),
        endpoint: panel.querySelector("#d3-endpoint"),
        strength: panel.querySelector("#d3-strength"),
        phrase: panel.querySelector("#d3-unlock-phrase"),
        analyze: panel.querySelector("#d3-analyze"),
        unlock: panel.querySelector("#d3-unlock"),
        step: panel.querySelector("#d3-step"),
        auto: panel.querySelector("#d3-auto"),
      };
      if (!testSurface().allowed) {
        [ui.phrase, ui.unlock, ui.step, ui.auto].forEach((element) => {
          element.style.display = "none";
        });
      }
      const runtime = {
        tracker: null,
        trackerSource: null,
        subscribed: false,
        health: null,
        authInstance: "",
        latestResponse: null,
        latestSnapshot: null,
        latestDomState: null,
        latestFingerprint: "",
        lastAnalyzedFingerprint: "",
        lastExecutedFingerprint: "",
        pendingAckFingerprint: "",
        ackTimer: 0,
        inFlight: false,
        unlocked: false,
        auto: false,
        refreshTimer: 0,
        pendingAnalyzeReason: "",
        healthGeneration: 0,
        remaining: null,
      };

      function setStatus(text) {
        ui.status.textContent = String(text);
      }

      function setDecision(response) {
        if (!isD3ResponseForInstance(response, runtime.authInstance)) {
          ui.decision.textContent = response && response.engine
            ? `Backend returned ${response.engine}; execution remains blocked.`
            : "No valid D3 decision.";
          return;
        }
        const recommendation = response.recommendation;
        const value = Number(recommendation.value);
        ui.decision.textContent = [
          `action ${recommendation.action_id}: ${recommendation.label || actionExecutionPlan(recommendation.action_id).kind}`,
          Number.isFinite(value) ? `value ${value.toFixed(3)}` : "",
          `engine ${response.engine}`,
        ].filter(Boolean).join("\n");
      }

      function setReservationMemory(snapshot) {
        const entries = visibleReservationMemory(snapshot);
        ui.memory.textContent = entries.length
          ? `明牌预约记忆\n${entries.map((entry) => `${entry.player_name}：T${entry.tier} #${entry.card_id}`).join("\n")}`
          : "明牌预约记忆\n暂无已观察到的明牌预约";
      }

      function syncControllerTelemetry(snapshot, gd) {
        if (!snapshot || !runtime.tracker) return;
        const order = playerOrder(gd, runtime.tracker);
        panel.dataset.playerId = currentPlayerId();
        panel.dataset.activePlayerId = String(
          order[snapshot.current_player]
          || runtime.tracker.activePlayer
          || "",
        );
        panel.dataset.plies = String(Math.max(0, toInt(snapshot.plies, 0)));
        panel.dataset.gameState = String(runtime.tracker.gamestateName || "");
        panel.dataset.scores = JSON.stringify(order.map((id) => ({
          id: String(id),
          score: Math.max(
            0,
            toInt(
              runtime.tracker.players[id] && runtime.tracker.players[id].score,
              0,
            ),
          ),
        })));
      }

      function testSurface() {
        return executionContext({
          hostname: location.hostname,
        });
      }

      function syncButtons() {
        const native = isPinnedD3Health(runtime.health);
        const decision = isD3ResponseForInstance(runtime.latestResponse, runtime.authInstance);
        const allowed = testSurface().allowed;
        const enabled = runtime.unlocked && native && decision && allowed;
        ui.step.disabled = !enabled;
        ui.auto.disabled = !enabled;
        ui.auto.textContent = `Auto: ${runtime.auto ? "On" : "Off"}`;
        ui.mode.textContent = runtime.unlocked ? (runtime.auto ? "Auto armed" : "Step armed") : "Observe";
        panel.dataset.armed = runtime.unlocked ? "true" : "false";
        ui.analyze.disabled = runtime.inFlight || runtime.remaining === 0;
        ui.analyze.textContent = runtime.inFlight
          ? "AI 推理中…"
          : (Number.isInteger(runtime.remaining)
            ? `AI 建议，剩余 ${runtime.remaining}/3`
            : "AI 建议，每局限 3 次");
      }

      async function checkHealth() {
        const generation = runtime.healthGeneration + 1;
        runtime.healthGeneration = generation;
        const advisorEndpoint = endpoint();
        const token = advisorToken();
        const isCurrentCheck = () => (
          generation === runtime.healthGeneration
          && endpoint() === advisorEndpoint
          && advisorToken() === token
        );
        try {
          if (!isCloudAdvisorEndpoint(advisorEndpoint)) {
            throw new Error("advisor endpoint must be the pinned Tencent Cloud API");
          }
          if (!token) {
            throw new Error("set the Tencent Cloud API token in extension settings");
          }
          const health = await requestJson(healthEndpoint(advisorEndpoint), {
            timeoutMs: 5000,
            headers: authHeaders(token),
          });
          if (!isCurrentCheck()) return;
          runtime.health = health;
          runtime.authInstance = isPinnedD3Health(health)
            ? health.worker.model_sha
            : "";
          if (!isPinnedD3Health(runtime.health)) {
            setStatus("Tencent Cloud responded, but the pinned champion attestation is invalid.");
          }
        } catch (error) {
          if (!isCurrentCheck()) return;
          runtime.health = null;
          runtime.authInstance = "";
          setStatus(`Tencent Cloud D3 unavailable: ${error.message}`);
        }
        syncButtons();
      }

      function ensureTracker(gd) {
        if (!runtime.tracker || runtime.trackerSource !== gd) {
          runtime.tracker = createPublicStateTracker(gd);
          runtime.trackerSource = gd;
        }
        if (!runtime.subscribed) subscribeNotifications();
        return runtime.tracker;
      }

      function subscribeNotifications() {
        const dojo = root.dojo || (typeof globalThis !== "undefined" && globalThis.dojo);
        if (!dojo || typeof dojo.subscribe !== "function" || !runtime.tracker) return;
        const names = [
          "coins",
          "buyCard",
          "reserveCard",
          "revealCard",
          "updateScore",
          "gainNoble",
          "getNoble",
          "takeNoble",
          "claimNoble",
        ];
        names.forEach((name) => {
          dojo.subscribe(`notif_${name}`, null, (notification) => {
            const args = notification && notification.args || notification || {};
            const meta = notification && typeof notification === "object" ? notification : {};
            runtime.tracker.apply(name, args, meta);
            scheduleRefresh(`notif_${name}`, 650);
          });
        });
        dojo.subscribe("gameStateChange", null, (state) => {
          const payload = state && state.args && state.name
            ? state
            : state && state.args || state || {};
          runtime.tracker.apply("gameStateChange", payload);
          scheduleRefresh("gameStateChange", 250);
        });
        dojo.subscribe("activePlayerChange", null, (activePlayer) => {
          const playerId = typeof activePlayer === "object"
            ? activePlayer.active_player || activePlayer.player_id || activePlayer.id
            : activePlayer;
          runtime.tracker.apply("gameStateChange", { active_player: playerId });
          scheduleRefresh("activePlayerChange", 250);
        });
        runtime.subscribed = true;
      }

      function isOurTurn(snapshot, gd) {
        const order = playerOrder(gd, runtime.tracker);
        return Boolean(
          currentPlayerId()
          && order[snapshot.current_player]
          && String(order[snapshot.current_player]) === currentPlayerId(),
        );
      }

      function canExecuteNow() {
        const gd = currentGameDatas();
        if (!gd || !runtime.latestSnapshot) return { ok: false, reason: "state_missing" };
        if (!runtime.unlocked) return { ok: false, reason: "test_not_unlocked" };
        if (!testSurface().allowed) return { ok: false, reason: "not_a_test_surface" };
        if (!isCloudAdvisorEndpoint(endpoint())) return { ok: false, reason: "advisor_not_pinned_cloud" };
        if (!isPinnedD3Health(runtime.health)) return { ok: false, reason: "pinned_d3_health_missing" };
        if (!isD3ResponseForInstance(runtime.latestResponse, runtime.authInstance)) {
          return { ok: false, reason: "authenticated_d3_decision_missing" };
        }
        const actionId = runtime.latestResponse.recommendation.action_id;
        const possibleActions = runtime.tracker && runtime.tracker.possibleActions || [];
        if (!isActionLegalForBgaState(actionId, possibleActions)) {
          return { ok: false, reason: "recommended_action_not_legal" };
        }
        const freshDomState = collectDomState(document, gd, runtime.tracker);
        const freshSnapshot = buildPublicSnapshot(gd, runtime.tracker, freshDomState);
        if (!freshSnapshot.supported) return { ok: false, reason: "unsupported_snapshot" };
        if (!isOurTurn(freshSnapshot, gd)) return { ok: false, reason: "not_our_turn" };
        const fingerprint = turnFingerprint(gd, runtime.tracker, freshSnapshot);
        if (fingerprint !== runtime.latestFingerprint) return { ok: false, reason: "stale_decision" };
        if (fingerprint === runtime.lastExecutedFingerprint) return { ok: false, reason: "turn_already_executed" };
        runtime.latestSnapshot = freshSnapshot;
        runtime.latestDomState = freshDomState;
        return { ok: true, fingerprint };
      }

      function clearAcknowledgement() {
        clearTimeout(runtime.ackTimer);
        runtime.ackTimer = 0;
        runtime.pendingAckFingerprint = "";
      }

      function waitForAcknowledgement(fingerprint, actionId) {
        clearAcknowledgement();
        runtime.pendingAckFingerprint = fingerprint;
        runtime.ackTimer = setTimeout(() => {
          if (runtime.pendingAckFingerprint !== fingerprint) return;
          runtime.auto = false;
          runtime.unlocked = false;
          setStatus(
            `BGA acknowledgement timed out for action ${actionId}; `
            + "execution is hard-locked. Reload the table and inspect the BGA action state.",
          );
          syncButtons();
        }, 15_000);
      }

      async function executeLatest() {
        const gate = canExecuteNow();
        if (!gate.ok) {
          setStatus(`Execution blocked: ${gate.reason}`);
          return;
        }
        const actionId = runtime.latestResponse.recommendation.action_id;
        runtime.lastExecutedFingerprint = gate.fingerprint;
        waitForAcknowledgement(gate.fingerprint, actionId);
        syncButtons();
        setStatus(`Clicking action ${actionId} through the visible BGA frontend…`);
        try {
          const result = await executeFrontendAction(actionId, {
            document,
            marketNodes: runtime.latestDomState && runtime.latestDomState.marketNodes,
            playerId: currentPlayerId(),
            reservedCards: runtime.latestSnapshot
              && runtime.latestSnapshot.players[runtime.latestSnapshot.current_player]
              && runtime.latestSnapshot.players[runtime.latestSnapshot.current_player].reserved,
          });
          setStatus(`Frontend action ${actionId} clicked (${result.clickedCount} click targets). Waiting for BGA acknowledgement.`);
          scheduleRefresh("post_click", 1600);
        } catch (error) {
          runtime.auto = false;
          clearAcknowledgement();
          if (toInt(error.clickedCount, 0) > 0) {
            runtime.unlocked = false;
            setStatus(`Partial frontend selection detected and execution hard-locked: ${error.message}. Cancel it in BGA, then reload the table.`);
          } else {
            runtime.lastExecutedFingerprint = "";
            setStatus(`Frontend click preflight failed closed: ${error.message}`);
          }
          syncButtons();
        }
      }

      async function analyze(reason = "manual") {
        const gd = currentGameDatas();
        if (!gd || !gd.carddb || !gd.market || !gd.players) {
          setStatus("Waiting for BGA base Splendor gamedatas.");
          return;
        }
        const tracker = ensureTracker(gd);
        const domState = collectDomState(document, gd, tracker);
        const snapshot = buildPublicSnapshot(gd, tracker, domState);
        const fingerprint = turnFingerprint(gd, tracker, snapshot);
        runtime.latestSnapshot = snapshot;
        runtime.latestDomState = domState;
        runtime.latestFingerprint = fingerprint;
        renderPurchaseStatuses(snapshot, domState, document);
        syncControllerTelemetry(snapshot, gd);
        setReservationMemory(snapshot);
        if (runtime.pendingAckFingerprint) {
          if (fingerprint === runtime.pendingAckFingerprint) {
            setStatus("Waiting for BGA acknowledgement of the frontend click.");
            return;
          }
          clearAcknowledgement();
        }
        if (!snapshot.supported) {
          setStatus(`Unsupported state: ${snapshot.warnings.join(" ")}`);
          runtime.latestResponse = null;
          setDecision(null);
          syncButtons();
          return;
        }
        if (reason !== "manual") {
          setStatus("公开状态已同步；需要时点击 AI 建议（本局最多 3 次）。");
          syncButtons();
          return;
        }
        if (!isOurTurn(snapshot, gd) && reason !== "manual") {
          setStatus("D3 synced; waiting for our turn.");
          return;
        }
        if (runtime.inFlight) {
          runtime.pendingAnalyzeReason = reason;
          return;
        }
        if (fingerprint === runtime.lastAnalyzedFingerprint && reason !== "manual") return;
        const advisorEndpoint = endpoint();
        const token = advisorToken();
        if (!isCloudAdvisorEndpoint(advisorEndpoint)) {
          setStatus("D3 analyze blocked: advisor endpoint must be the pinned Tencent Cloud API.");
          return;
        }
        if (!token || !runtime.authInstance) {
          setStatus("D3 analyze blocked: set and verify the Geminus Cloud API token first.");
          return;
        }
        runtime.inFlight = true;
        syncButtons();
        setStatus(`D3 searching from public state (${snapshot.plies} plies, ${reason})…`);
        try {
          const cloudResult = await requestJson(advisorEndpoint, {
            method: "POST",
            body: {
              platform: "bga",
              game_id: bgaGameId(location.href),
              state: snapshotToCloudState(snapshot),
              thinking_strength: thinkingStrength(),
              request_id: `gemhud-${snapshot.plies}-${Date.now()}`,
            },
            headers: authHeaders(token),
            timeoutMs: 160000,
          });
          const response = cloudInferenceToAdvisorResponse(cloudResult);
          runtime.remaining = response.quota && response.quota.remaining;
          if (runtime.latestFingerprint !== fingerprint) {
            setStatus("Discarded stale D3 response after the BGA state changed.");
            return;
          }
          if (endpoint() !== advisorEndpoint) {
            setStatus("Discarded D3 response after the advisor endpoint changed.");
            return;
          }
          runtime.latestResponse = response;
          setDecision(response);
          if (!isD3ResponseForInstance(response, runtime.authInstance)) {
            setStatus("D3 unavailable: response is not bound to the authenticated advisor instance.");
          } else {
            runtime.lastAnalyzedFingerprint = fingerprint;
            setStatus(`D3 ready: action ${response.recommendation.action_id} (${response.recommendation.label || "base action"}).`);
          }
          syncButtons();
          if (runtime.auto && canExecuteNow().ok) {
            setTimeout(() => executeLatest(), 900);
          }
        } catch (error) {
          if (Number.isInteger(error.remaining)) runtime.remaining = error.remaining;
          runtime.latestResponse = null;
          setDecision(null);
          setStatus(`D3 analyze failed: ${error.message}`);
          syncButtons();
        } finally {
          runtime.inFlight = false;
          syncButtons();
          if (runtime.pendingAnalyzeReason) {
            const pendingReason = runtime.pendingAnalyzeReason;
            runtime.pendingAnalyzeReason = "";
            setTimeout(() => analyze(pendingReason), 0);
          }
        }
      }

      function scheduleRefresh(reason, delayMs = 700) {
        clearTimeout(runtime.refreshTimer);
        runtime.refreshTimer = setTimeout(() => analyze(reason), delayMs);
      }

      function trustedUiEvent(event) {
        if (event && event.isTrusted === true) return true;
        setStatus("Ignored an untrusted scripted UI event.");
        return false;
      }

      ui.analyze.addEventListener("click", (event) => {
        if (!trustedUiEvent(event)) return;
        analyze("manual");
      });
      ui.strength.addEventListener("change", (event) => {
        if (!trustedUiEvent(event)) return;
        const value = String(ui.strength.value || "medium").toLowerCase();
        storeThinkingStrength(THINKING_STRENGTHS.has(value) ? value : "medium");
        runtime.latestResponse = null;
        runtime.lastAnalyzedFingerprint = "";
        setStatus(`Thinking strength changed to ${thinkingStrength()}.`);
        syncButtons();
      });
      ui.unlock.addEventListener("click", (event) => {
        if (!trustedUiEvent(event)) return;
        if (runtime.unlocked) {
          runtime.unlocked = false;
          runtime.auto = false;
          setStatus("Execution locked; observe-only mode restored.");
          syncButtons();
          return;
        }
        const surface = testSurface();
        if (!surface.allowed) {
          setStatus("Unlock refused: frontend execution is available only on BGA Studio.");
          return;
        }
        const entered = ui.phrase.value;
        ui.phrase.value = "";
        if (entered !== UNLOCK_PHRASE) {
          setStatus("Unlock phrase did not match; observe-only mode remains active.");
          return;
        }
        runtime.unlocked = true;
        setStatus(`Frontend test execution unlocked (${surface.reason}).`);
        syncButtons();
      });
      ui.step.addEventListener("click", (event) => {
        if (!trustedUiEvent(event)) return;
        executeLatest();
      });
      ui.auto.addEventListener("click", (event) => {
        if (!trustedUiEvent(event)) return;
        runtime.auto = !runtime.auto;
        syncButtons();
        if (runtime.auto && canExecuteNow().ok) executeLatest();
      });

      if (typeof GM_registerMenuCommand === "function") {
        GM_registerMenuCommand("Set D3 advisor launch token", () => {
          const entered = globalThis.prompt(
            "Paste the Geminus Cloud API token:",
            "",
          );
          if (entered == null) return;
          const token = String(entered).trim();
          if (!/^[A-Za-z0-9_-]{40,}$/.test(token)) {
            setStatus("Token refused: expected the base64url token printed by the launcher.");
            return;
          }
          storeAdvisorToken(token);
          runtime.health = null;
          runtime.authInstance = "";
          runtime.latestResponse = null;
          runtime.lastAnalyzedFingerprint = "";
          setStatus("API token stored privately; authenticating Tencent Cloud D3…");
          checkHealth().then(() => analyze("token_change"));
        });
      }

      const observer = new MutationObserver((records) => {
        if (records.every((record) => panel.contains(record.target))) return;
        scheduleRefresh("dom_mutation", 750);
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
      checkHealth().then(() => analyze("initial"));
    }

    return {
      VERSION,
      actionExecutionPlan,
      buildPublicSnapshot,
      cloudInferenceToAdvisorResponse,
      collectDomState,
      createPublicStateTracker,
      executeFrontendAction,
      executionContext,
      healthEndpoint,
      isD3Response,
      isD3ResponseForInstance,
      isActionLegalForBgaState,
      isCloudAdvisorEndpoint,
      isPinnedD3Health,
      snapshotToCloudState,
      bgaGameId,
      visibleReservationMemory,
      renderPurchaseStatuses,
      start,
      turnFingerprint,
    };
  },
);
