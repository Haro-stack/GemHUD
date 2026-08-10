(function exposeHullQinGemHud(root, factory) {
  "use strict";

  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else api.start();
})(typeof window !== "undefined" ? window : globalThis, function createHullQinGemHud(root) {
  "use strict";

  const CARD_TIER = (() => {
    const base = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2];
    return base.concat(base, base, base, base);
  })();
  const ENDPOINT = "https://zephyrlabs.cloud/api/geminus/v1/infer";
  const STRENGTHS = new Set(["low", "medium", "high", "max"]);

  class Reader {
    constructor(bytes) {
      this.bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
      this.pos = 0;
      this.len = this.bytes.length;
    }
    eof() { return this.pos >= this.len; }
    uint32() {
      let value = 0;
      let shift = 0;
      while (this.pos < this.len) {
        const byte = this.bytes[this.pos++];
        value |= (byte & 0x7f) << shift;
        if ((byte & 0x80) === 0) return value >>> 0;
        shift += 7;
      }
      return value >>> 0;
    }
    uint64() {
      let value = 0n;
      let shift = 0n;
      while (this.pos < this.len) {
        const byte = this.bytes[this.pos++];
        value |= BigInt(byte & 0x7f) << shift;
        if ((byte & 0x80) === 0) return Number(value);
        shift += 7n;
      }
      return Number(value);
    }
    bool() { return this.uint32() !== 0; }
    fixed32() {
      const value = (
        this.bytes[this.pos]
        | (this.bytes[this.pos + 1] << 8)
        | (this.bytes[this.pos + 2] << 16)
        | (this.bytes[this.pos + 3] << 24)
      ) >>> 0;
      this.pos = Math.min(this.len, this.pos + 4);
      return value;
    }
    bytesField() {
      const length = this.uint32();
      const end = Math.min(this.len, this.pos + length);
      const value = this.bytes.slice(this.pos, end);
      this.pos = end;
      return value;
    }
    string() { return new TextDecoder().decode(this.bytesField()); }
    subReader() { return new Reader(this.bytesField()); }
    skip(wireType) {
      if (wireType === 0) this.uint64();
      else if (wireType === 1) this.pos = Math.min(this.len, this.pos + 8);
      else if (wireType === 2) this.pos = Math.min(this.len, this.pos + this.uint32());
      else if (wireType === 5) this.pos = Math.min(this.len, this.pos + 4);
      else this.pos = this.len;
    }
  }

  function readPackedOrSingle(reader, tag, output) {
    if ((tag & 7) === 2) {
      const packed = reader.subReader();
      while (!packed.eof()) output.push(packed.uint32());
    } else output.push(reader.uint32());
  }

  function decodePlayerInfo(reader) {
    const output = { name: "", offline: false };
    while (!reader.eof()) {
      const tag = reader.uint32();
      if ((tag >>> 3) === 1) output.offline = reader.bool();
      else if ((tag >>> 3) === 4) output.name = reader.string();
      else reader.skip(tag & 7);
    }
    return output;
  }

  function decodeRoom(reader) {
    const output = {
      state: 0, position: 0, playerList: [], gameTime: 0,
      gameVersion: 0, gameData: new Uint8Array(), create: 0, id: "",
    };
    while (!reader.eof()) {
      const tag = reader.uint32();
      const field = tag >>> 3;
      if (field === 3) output.state = reader.uint32();
      else if (field === 4) output.position = reader.uint32();
      else if (field === 6) output.playerList.push(decodePlayerInfo(reader.subReader()));
      else if (field === 7) output.gameTime = reader.uint64();
      else if (field === 8) output.gameVersion = reader.uint32();
      else if (field === 9) output.gameData = reader.bytesField();
      else if (field === 11) output.create = reader.fixed32();
      else if (field === 12) output.id = reader.string();
      else reader.skip(tag & 7);
    }
    return output;
  }

  function decodeServerEvent(reader) {
    const output = { key: 0, time: 0, from: 0, payload: 0, data: new Uint8Array() };
    while (!reader.eof()) {
      const tag = reader.uint32();
      const field = tag >>> 3;
      if (field === 1) output.key = reader.uint32();
      else if (field === 2) output.time = reader.uint64();
      else if (field === 3) output.from = reader.uint32();
      else if (field === 4) output.payload = reader.uint32();
      else if (field === 5) output.data = reader.bytesField();
      else reader.skip(tag & 7);
    }
    return output;
  }

  function decodeWsData(bytes) {
    const reader = new Reader(bytes);
    const output = {};
    while (!reader.eof()) {
      const tag = reader.uint32();
      if ((tag >>> 3) === 1) output.room = decodeRoom(reader.subReader());
      else if ((tag >>> 3) === 2) output.event = decodeServerEvent(reader.subReader());
      else reader.skip(tag & 7);
    }
    return output;
  }

  function decodeOperation(reader) {
    const output = { type: 0, playerId: 0, card: 0, cardPos: 0 };
    while (!reader.eof()) {
      const tag = reader.uint32();
      const field = tag >>> 3;
      if (field === 1) output.type = reader.uint32();
      else if (field === 2) output.playerId = reader.uint32();
      else if (field === 3) output.card = reader.uint32();
      else if (field === 4) output.cardPos = reader.uint32();
      else reader.skip(tag & 7);
    }
    return output;
  }

  function decodeGameData(bytes) {
    const reader = new Reader(bytes);
    const output = { state: 0, cardList: [], nobleList: [], gem: new Uint8Array(), lastOp: null };
    while (!reader.eof()) {
      const tag = reader.uint32();
      const field = tag >>> 3;
      if (field === 1) output.state = reader.uint32();
      else if (field === 2) readPackedOrSingle(reader, tag, output.cardList);
      else if (field === 3) readPackedOrSingle(reader, tag, output.nobleList);
      else if (field === 4) output.gem = reader.bytesField();
      else if (field === 5) output.lastOp = decodeOperation(reader.subReader());
      else reader.skip(tag & 7);
    }
    return output;
  }

  function readBits3(bytes, bitPosition) {
    const byteIndex = Math.floor(bitPosition / 8);
    const offset = bitPosition % 8;
    if (byteIndex >= bytes.length) return [0, bitPosition + 3];
    const raw = offset + 3 <= 8
      ? bytes[byteIndex]
      : ((bytes[byteIndex] << 8) | (bytes[byteIndex + 1] || 0));
    const shifted = raw >> ((offset + 3 <= 8 ? 8 : 16) - 3 - offset);
    return [shifted & 7, bitPosition + 3];
  }

  function ccbsState(room, gameData) {
    const playerCount = room.playerList.length;
    const state = {
      waitFor: gameData.state & 3,
      waitThrowing: Boolean(gameData.state & 4),
      bankGem: [0, 0, 0, 0, 0, 0],
      bankCard: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
      bankLeftCardCount: [0, 0, 0],
      bankNoble: new Array(playerCount + 1).fill(0),
      playerGem: Array.from({ length: playerCount }, () => [0, 0, 0, 0, 0, 0]),
      playerCard: Array.from({ length: playerCount }, () => []),
      playerBooked: Array.from({ length: playerCount }, () => []),
      playerNoble: Array.from({ length: playerCount }, () => []),
      lastOp: gameData.lastOp || { type: 0 },
    };
    let bit = 0;
    for (let gem = 0; gem < 6; gem += 1) [state.bankGem[gem], bit] = readBits3(gameData.gem, bit);
    for (let player = 0; player < playerCount; player += 1) {
      for (let gem = 0; gem < 6; gem += 1) [state.playerGem[player][gem], bit] = readBits3(gameData.gem, bit);
    }
    gameData.cardList.forEach((flag, cardId) => {
      const slotOrPlayer = flag & 3;
      if (flag & 8) {
        if (flag & 4) state.bankLeftCardCount[CARD_TIER[cardId]] += 1;
        else state.bankCard[CARD_TIER[cardId]][slotOrPlayer] = cardId + 1;
      } else if (flag & 4) state.playerCard[slotOrPlayer]?.push(cardId);
      else state.playerBooked[slotOrPlayer]?.push(cardId);
    });
    gameData.nobleList.forEach((flag, nobleId) => {
      const slotOrPlayer = flag & 7;
      if (flag & 16) {
        if (!(flag & 8)) state.bankNoble[slotOrPlayer] = nobleId + 1;
      } else state.playerNoble[slotOrPlayer]?.push(nobleId);
    });
    return state;
  }

  function cloneReservationMemory(memory) {
    const copy = new Map();
    if (memory instanceof Map) {
      for (const [player, cards] of memory) copy.set(Number(player), new Set(cards));
    }
    return copy;
  }

  function applyFaceupReservationMemory(memory, operation) {
    const updated = cloneReservationMemory(memory);
    const player = Number(operation && operation.playerId);
    const cardId = Number(operation && operation.card) - 1;
    if (!Number.isInteger(player) || player < 0 || !Number.isInteger(cardId) || cardId < 0 || cardId >= 90) {
      return updated;
    }
    const cards = updated.get(player) || new Set();
    const type = Number(operation.type);
    const cardPosition = Number(operation.cardPos);
    if (type === 2 && Number.isInteger(cardPosition) && cardPosition >= 0 && cardPosition < 4) {
      cards.add(cardId);
    } else if (type === 4) {
      cards.delete(cardId);
    }
    updated.set(player, cards);
    return updated;
  }

  function hullqinGameId(roomId, gameStartedAt) {
    const room = String(roomId || "").toLowerCase();
    const startedAt = Number(gameStartedAt);
    if (!/^[a-z0-9]{3,8}(?:_[1-9]|_1[0-9])?$/.test(room)) throw new Error("Hullqin room id is invalid");
    if (!Number.isSafeInteger(startedAt) || startedAt < 1_000_000_0000) {
      throw new Error("Hullqin game start is invalid");
    }
    return `${room}:${startedAt}`;
  }

  function publicStateForSuggestion(state, viewerSeat, memory = new Map()) {
    if (!Number.isInteger(viewerSeat) || viewerSeat < 0 || viewerSeat >= state.playerGem.length) {
      throw new Error("Hullqin viewer seat is invalid");
    }
    const playerBooked = state.playerBooked.map((cards, player) => {
      const known = memory instanceof Map && memory.get(player) instanceof Set
        ? memory.get(player)
        : new Set();
      const reservations = cards.map((cardId) => {
        const visible = known.has(cardId);
        const item = { tier: CARD_TIER[cardId], visible };
        if (player === viewerSeat || visible) item.card_id = cardId;
        return item;
      });
      if (player !== viewerSeat) reservations.sort((left, right) => (
        left.tier - right.tier
        || Number(right.visible) - Number(left.visible)
        || Number(left.card_id ?? -1) - Number(right.card_id ?? -1)
      ));
      return reservations;
    });
    return {
      schema: "geminus-hullqin-public-state-v1",
      waitFor: state.waitFor,
      waitThrowing: state.waitThrowing,
      bankGem: state.bankGem.slice(),
      bankCard: state.bankCard.map((row) => row.map((card) => card ? card - 1 : null)),
      bankLeftCardCount: state.bankLeftCardCount.slice(),
      bankNoble: state.bankNoble.map((noble) => noble ? noble - 1 : null),
      playerGem: state.playerGem.map((row) => row.slice()),
      playerCard: state.playerCard.map((row) => row.slice()),
      playerBooked,
      playerNoble: state.playerNoble.map((row) => row.slice()),
      bot_seat: viewerSeat,
    };
  }

  function nextHullqinSession(previous, room, now) {
    const active = Number(room && room.state) !== 0;
    const current = previous && typeof previous === "object" ? previous : null;
    if (!active) {
      return {
        ...(current || {}),
        startedAt: current && Number(current.startedAt) || 0,
        active: false,
        lastVersion: Number(room && room.gameVersion) || 0,
      };
    }
    const currentVersion = Number(room && room.gameVersion) || 0;
    const continuing = current
      && current.active === true
      && Number(current.startedAt) >= 1_000_000_0000
      && currentVersion >= (Number(current.lastVersion) || 0);
    return {
      ...(current || {}),
      startedAt: continuing ? Number(current.startedAt) : Number(now),
      active: true,
      lastVersion: Number(room && room.gameVersion) || 0,
    };
  }

  const runtime = {
    room: null,
    state: null,
    memory: new Map(),
    session: null,
    lastMemoryVersion: null,
    panel: null,
    status: null,
    memoryNode: null,
    result: null,
    button: null,
    inFlight: false,
    remaining: null,
  };

  function roomIdFromLocation() {
    const match = String(root.location && root.location.pathname || "").match(/^\/ccbs\/([a-z0-9]{3,8}(?:_[1-9]|_1[0-9])?)\/?$/);
    return match ? match[1] : "";
  }

  function sessionStorageKey(roomId) { return `gemhud.hullqin.session.${roomId}`; }

  function deserializeMemory(value) {
    const memory = new Map();
    if (!Array.isArray(value)) return memory;
    value.forEach((entry) => {
      if (!Array.isArray(entry) || !Number.isInteger(Number(entry[0])) || !Array.isArray(entry[1])) return;
      memory.set(Number(entry[0]), new Set(entry[1].map(Number).filter((card) => card >= 0 && card < 90)));
    });
    return memory;
  }

  function persistSession() {
    if (!runtime.room || !runtime.session) return;
    const document = {
      ...runtime.session,
      memory: [...runtime.memory].map(([player, cards]) => [player, [...cards]]),
    };
    try {
      root.localStorage.setItem(sessionStorageKey(runtime.room.id), JSON.stringify(document));
    } catch {}
  }

  function loadSession(roomId) {
    try {
      const parsed = JSON.parse(root.localStorage.getItem(sessionStorageKey(roomId)) || "null");
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function pruneMemory(memory, state) {
    const updated = cloneReservationMemory(memory);
    for (const [player, cards] of updated) {
      const current = new Set(state.playerBooked[player] || []);
      for (const card of cards) if (!current.has(card)) cards.delete(card);
    }
    return updated;
  }

  function setStatus(text) {
    if (runtime.status) runtime.status.textContent = String(text);
  }

  function syncButton() {
    if (!runtime.button) return;
    runtime.button.disabled = runtime.inFlight || !runtime.state || !runtime.room || !runtime.room.position;
    const suffix = Number.isInteger(runtime.remaining) ? `，剩余 ${runtime.remaining}/3` : "，每局限 3 次";
    runtime.button.textContent = runtime.inFlight ? "AI 推理中…" : `AI 建议${suffix}`;
  }

  function renderMemory() {
    if (!runtime.memoryNode) return;
    const entries = [];
    for (const [player, cards] of runtime.memory) {
      const name = String(runtime.room && runtime.room.playerList[player] && runtime.room.playerList[player].name || `P${player + 1}`);
      for (const card of cards) entries.push(`${name}：T${CARD_TIER[card] + 1} #${card + 1}`);
    }
    runtime.memoryNode.textContent = entries.length
      ? `明牌预约记忆\n${entries.join("\n")}`
      : "明牌预约记忆\n暂无已观察到的明牌预约";
  }

  function renderPurchaseStatuses() {
    const helper = root.GemHudCardStatus;
    const viewer = Number(runtime.room && runtime.room.position) - 1;
    if (!helper || !runtime.state || viewer < 0 || viewer >= runtime.state.playerGem.length) return 0;
    helper.ensureStyles(root.document);
    const bonuses = [0, 0, 0, 0, 0];
    (runtime.state.playerCard[viewer] || []).forEach((cardId) => {
      const color = Math.floor(Number(cardId) / 18);
      if (color >= 0 && color < 5) bonuses[color] += 1;
    });
    let rendered = 0;
    runtime.state.bankCard.forEach((row, tier) => row.forEach((encodedCardId, slot) => {
      const cardId = Number(encodedCardId) - 1;
      const cost = helper.cardCost(cardId);
      const node = root.document && root.document.querySelector(`#ccbs-card-${tier}-${slot}`);
      if (!node || !cost) return;
      helper.attachBadge(node, helper.purchaseStatus(cost, runtime.state.playerGem[viewer], bonuses));
      rendered += 1;
    }));
    return rendered;
  }

  function ensurePanel() {
    if (runtime.panel || !root.document || !root.document.body) return;
    const style = root.document.createElement("style");
    style.textContent = `
      #geminus-hullqin-helper{position:fixed;right:12px;bottom:12px;z-index:2147483646;width:260px;padding:12px;border:1px solid #6657d9;border-radius:12px;background:rgba(20,18,32,.95);color:#f7f5ff;font:13px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px #0007}
      #geminus-hullqin-helper .gh-title{font-weight:700;margin-bottom:8px}
      #geminus-hullqin-helper .gh-box{white-space:pre-line;background:#ffffff0d;border-radius:8px;padding:8px;margin:7px 0}
      #geminus-hullqin-helper button{width:100%;border:0;border-radius:8px;padding:9px;background:#7667f2;color:white;font-weight:700;cursor:pointer}
      #geminus-hullqin-helper button:disabled{opacity:.55;cursor:wait}
    `;
    (root.document.head || root.document.documentElement).appendChild(style);
    const panel = root.document.createElement("section");
    panel.id = "geminus-hullqin-helper";
    panel.innerHTML = `
      <div class="gh-title">GemHUD · Hullqin 辅助</div>
      <div id="gh-status" class="gh-box">等待 Hullqin 对局状态…</div>
      <div id="gh-memory" class="gh-box">明牌预约记忆\n暂无已观察到的明牌预约</div>
      <button id="gh-suggest" type="button">AI 建议，每局限 3 次</button>
      <div id="gh-result" class="gh-box">尚未请求 AI 建议</div>
    `;
    root.document.body.appendChild(panel);
    runtime.panel = panel;
    runtime.status = panel.querySelector("#gh-status");
    runtime.memoryNode = panel.querySelector("#gh-memory");
    runtime.result = panel.querySelector("#gh-result");
    runtime.button = panel.querySelector("#gh-suggest");
    runtime.button.addEventListener("click", (event) => {
      if (event.isTrusted !== true) return;
      requestSuggestion();
    });
    renderMemory();
    syncButton();
  }

  function requestJson(body) {
    return new Promise((resolve, reject) => {
      if (typeof root.GM_xmlhttpRequest !== "function") {
        reject(new Error("GemHUD extension bridge is unavailable"));
        return;
      }
      root.GM_xmlhttpRequest({
        method: "POST",
        url: ENDPOINT,
        data: JSON.stringify(body),
        timeout: 170000,
        onload: (response) => {
          let parsed;
          try { parsed = JSON.parse(String(response.responseText || "{}")); }
          catch { reject(new Error("AI API returned invalid JSON")); return; }
          if (Number(response.status) < 200 || Number(response.status) >= 300) {
            const detail = parsed && parsed.detail;
            const error = new Error(detail && detail.code === "game_suggestion_limit_reached"
              ? "本局 3 次 AI 建议已经用完"
              : String(detail && detail.message || detail || `AI API HTTP ${response.status}`));
            if (detail && Number.isInteger(detail.remaining)) error.remaining = detail.remaining;
            reject(error);
            return;
          }
          resolve(parsed);
        },
        onerror: () => reject(new Error("AI API request failed")),
        ontimeout: () => reject(new Error("AI API request timed out")),
      });
    });
  }

  async function requestSuggestion() {
    if (runtime.inFlight || !runtime.room || !runtime.state) return;
    const viewerSeat = Number(runtime.room.position) - 1;
    if (viewerSeat < 0 || viewerSeat >= runtime.state.playerGem.length) {
      setStatus("请先加入一个座位，再请求 AI 建议。");
      return;
    }
    if (!runtime.session || !runtime.session.active) {
      setStatus("当前还没有开始对局。");
      return;
    }
    runtime.inFlight = true;
    syncButton();
    setStatus("正在从公开状态计算 AI 建议…");
    try {
      const strengthValue = String(root.GM_getValue && root.GM_getValue("geminus.bgaD3.thinkingStrength", "medium") || "medium");
      const thinkingStrength = STRENGTHS.has(strengthValue) ? strengthValue : "medium";
      const result = await requestJson({
        platform: "hullqin",
        game_id: hullqinGameId(runtime.room.id, runtime.session.startedAt),
        state: {
          ...publicStateForSuggestion(runtime.state, viewerSeat, runtime.memory),
          game_version: Number(runtime.room.gameVersion) >>> 0,
          game_epoch: 0,
          dino_ply: Math.max(0, (Number(runtime.room.gameVersion) >>> 0) - 1),
        },
        thinking_strength: thinkingStrength,
        request_id: `gemhud-hullqin-${runtime.room.gameVersion}-${Date.now()}`,
      });
      runtime.remaining = Number(result.quota && result.quota.remaining);
      const candidate = Array.isArray(result.candidate_details)
        ? result.candidate_details.find((entry) => entry.action_id === result.action)
        : null;
      runtime.result.textContent = [
        `建议动作：${result.action}`,
        result.action_info && result.action_info.type ? `类型：${result.action_info.type}` : "",
        candidate && Number.isFinite(Number(candidate.q)) ? `评估：${Number(candidate.q).toFixed(3)}` : "",
      ].filter(Boolean).join("\n");
      setStatus(`AI 建议完成；服务器记录本局剩余 ${runtime.remaining}/3 次。`);
    } catch (error) {
      if (Number.isInteger(error.remaining)) runtime.remaining = error.remaining;
      setStatus(`AI 建议失败：${error.message}`);
    } finally {
      runtime.inFlight = false;
      syncButton();
    }
  }

  function handleRoom(room) {
    const expectedRoom = roomIdFromLocation();
    if (!room || room.id !== expectedRoom) return;
    const stored = runtime.session || loadSession(room.id);
    const previousStartedAt = stored && Number(stored.startedAt) || 0;
    runtime.session = nextHullqinSession(stored, room, Date.now());
    if (!runtime.memory.size && stored && Number(stored.startedAt) === Number(runtime.session.startedAt)) {
      runtime.memory = deserializeMemory(stored.memory);
    }
    if (previousStartedAt && previousStartedAt !== Number(runtime.session.startedAt)) {
      runtime.memory = new Map();
      runtime.remaining = null;
      runtime.lastMemoryVersion = null;
    }
    runtime.room = room;
    if (room.gameData instanceof Uint8Array && room.gameData.length) {
      const gameData = decodeGameData(room.gameData);
      runtime.state = ccbsState(room, gameData);
      if (runtime.lastMemoryVersion !== Number(room.gameVersion)) {
        runtime.memory = applyFaceupReservationMemory(runtime.memory, runtime.state.lastOp);
        runtime.lastMemoryVersion = Number(room.gameVersion);
      }
      runtime.memory = pruneMemory(runtime.memory, runtime.state);
    } else {
      runtime.state = null;
    }
    persistSession();
    ensurePanel();
    renderMemory();
    renderPurchaseStatuses();
    setStatus(room.state
      ? (room.position ? `已绑定房间 ${room.id}，你的座位 P${room.position}。` : "当前为观战状态；加入座位后才能请求建议。")
      : `房间 ${room.id} 尚未开始游戏。`);
    syncButton();
  }

  function handleWireMessage(bytes) {
    let decoded;
    try { decoded = decodeWsData(bytes); } catch { return; }
    if (decoded.room) {
      handleRoom({ ...decoded.room, id: decoded.room.id || roomIdFromLocation() });
      return;
    }
    if (decoded.event && decoded.event.key === 0 && runtime.room && decoded.event.data.length) {
      handleRoom({
        ...runtime.room,
        gameTime: Number(decoded.event.time) || runtime.room.gameTime,
        gameVersion: Number(decoded.event.payload) >>> 0,
        gameData: decoded.event.data,
      });
    }
  }

  function patchWebSocket() {
    if (!root.WebSocket || root.WebSocket.__gemhudHullqinPatched) return;
    const NativeWebSocket = root.WebSocket;
    class GemHudWebSocket extends NativeWebSocket {
      constructor(url, protocols) {
        super(url, protocols);
        this.addEventListener("message", (event) => {
          if (event.data instanceof ArrayBuffer) handleWireMessage(new Uint8Array(event.data));
          else if (event.data instanceof Blob) event.data.arrayBuffer().then((buffer) => handleWireMessage(new Uint8Array(buffer))).catch(() => {});
        });
      }
    }
    Object.defineProperty(GemHudWebSocket, "__gemhudHullqinPatched", { value: true });
    root.WebSocket = GemHudWebSocket;
  }

  function start() {
    patchWebSocket();
    const maybeShow = () => {
      if (root.__GEMHUD_EXTENSION_ENABLED__ !== true) return;
      if (root.document && root.document.body) ensurePanel();
      else root.document?.addEventListener("DOMContentLoaded", ensurePanel, { once: true });
    };
    root.addEventListener?.("gemhud-extension-config-ready", maybeShow);
    maybeShow();
  }

  return {
    applyFaceupReservationMemory,
    hullqinGameId,
    decodeGameData,
    decodeWsData,
    ccbsState,
    nextHullqinSession,
    publicStateForSuggestion,
    renderPurchaseStatuses,
    start,
  };
});
