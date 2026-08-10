const DEFAULT_ENDPOINT = "https://zephyrlabs.cloud/api/geminus/v1/infer";
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,}$/;
const THINKING_STRENGTHS = new Set(["low", "medium", "high", "max"]);

export function isAdvisorEndpoint(value, allowedPaths = ["/api/geminus/v1/infer"]) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:"
      && url.hostname === "zephyrlabs.cloud"
      && allowedPaths.includes(url.pathname.replace(/\/+$/, ""))
      && !url.username
      && !url.password
      && !url.search
      && !url.hash;
  } catch {
    return false;
  }
}

export function normalizeExtensionConfig(value = {}) {
  const endpoint = DEFAULT_ENDPOINT;
  const token = TOKEN_PATTERN.test(String(value.token || "")) ? String(value.token) : "";
  const enabled = value.enabled === true;
  const requestedStrength = String(value.thinkingStrength || "medium").toLowerCase();
  const thinkingStrength = THINKING_STRENGTHS.has(requestedStrength) ? requestedStrength : "medium";
  return { endpoint, token, enabled, thinkingStrength };
}

export function publicExtensionConfig(value = {}) {
  const config = normalizeExtensionConfig(value);
  return {
    endpoint: config.endpoint,
    hasToken: Boolean(config.token),
    enabled: config.enabled,
    thinkingStrength: config.thinkingStrength,
  };
}

export function assertExtensionEnabled(value = {}) {
  if (value.enabled !== true) throw new Error("GemHUD page processing is disabled");
}

function normalizeSupportedGamePage(value) {
  try {
    const url = new URL(String(value || ""));
    const hostname = url.hostname.toLowerCase();
    const supportedHost = hostname === "boardgamearena.com"
      || hostname.endsWith(".boardgamearena.com");
    const parts = url.pathname.split("/").filter(Boolean);
    if (url.protocol !== "https:") return null;
    if (supportedHost
      && parts.length >= 2
      && /^\d+$/.test(parts[0])
      && parts[1] === "splendor"
      && /^[1-9][0-9]{0,17}$/.test(url.searchParams.get("table") || "")) {
      return { platform: "bga", gameId: url.searchParams.get("table"), url };
    }
    if (hostname === "game.hullqin.cn"
      && parts.length === 2
      && parts[0] === "ccbs"
      && /^[a-z0-9]{3,8}(?:_[1-9]|_1[0-9])?$/.test(parts[1])) {
      return { platform: "hullqin", roomId: parts[1], url };
    }
    url.hash = "";
    return null;
  } catch {
    return null;
  }
}

export function validateAdvisorRequest(value = {}, context = {}) {
  const method = String(value.method || "GET").toUpperCase();
  if (!new Set(["GET", "POST"]).has(method)) {
    throw new Error("advisor request method refused");
  }
  const url = String(value.url || "");
  if (!isAdvisorEndpoint(url, ["/api/geminus/v1/infer", "/api/geminus/health"])) {
    throw new Error("advisor request URL refused");
  }
  const requestPath = new URL(url).pathname.replace(/\/+$/, "");
  if ((method === "GET" && requestPath !== "/api/geminus/health")
    || (method === "POST" && requestPath !== "/api/geminus/v1/infer")) {
    throw new Error("advisor request route refused");
  }
  const page = normalizeSupportedGamePage(context.pageUrl);
  if (!page) throw new Error("advisor request BGA page or Hullqin page refused");
  const body = value.body == null ? null : String(value.body);
  if (body != null && body.length > 512 * 1024) {
    throw new Error("advisor request body refused: exceeds 512 KiB");
  }
  if (method === "POST") {
    if (page.platform !== "hullqin") {
      throw new Error("advisor inference is available only from a Hullqin page");
    }
    let payload;
    try {
      payload = JSON.parse(body || "");
    } catch {
      throw new Error("advisor request payload refused");
    }
    const state = payload && payload.state;
    const platform = String(payload && payload.platform || "");
    const gameId = String(payload && payload.game_id || "");
    const identityMatchesPage = platform === "hullqin"
      && platform === page.platform
      && new RegExp(`^${page.roomId}:[1-9][0-9]{9,19}$`).test(gameId);
    if (!payload
      || !identityMatchesPage
      || !THINKING_STRENGTHS.has(String(payload.thinking_strength || ""))
      || !state || typeof state !== "object"
      || !Array.isArray(state.bankCard) || state.bankCard.length !== 3
      || state.bankCard.some((row) => !Array.isArray(row) || row.length !== 4)
      || !Array.isArray(state.playerGem) || state.playerGem.length !== 2
      || !Array.isArray(state.playerCard) || state.playerCard.length !== 2
      || !Array.isArray(state.playerBooked) || state.playerBooked.length !== 2
      || !Array.isArray(state.playerNoble) || state.playerNoble.length !== 2
      || !Number.isInteger(state.bot_seat)
      || !Number.isInteger(state.waitFor)) {
      throw new Error(identityMatchesPage
        ? "advisor request payload refused"
        : "advisor request game identity refused");
    }
  } else if (body != null) {
    throw new Error("advisor request payload refused");
  }
  return { method, url, body };
}
