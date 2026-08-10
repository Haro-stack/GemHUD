(() => {
  "use strict";
  const channel = "gemhud-extension-v1";
  const endpointKey = "geminus.bgaD3.endpoint";
  const tokenKey = "geminus.bgaD3.authToken";
  const strengthKey = "geminus.bgaD3.thinkingStrength";
  const managedTokenSentinel = "extension_managed_token_not_page_visible_0001";
  const pending = new Map();
  let sequence = 0;
  let config = {
    endpoint: "https://zephyrlabs.cloud/api/geminus/v1/infer",
    hasToken: false,
    enabled: false,
    thinkingStrength: "medium",
  };
  let ready = false;

  globalThis.__GEMHUD_EXTENSION_WAIT_FOR_CONFIG__ = true;
  globalThis.__GEMHUD_EXTENSION_ENABLED__ = false;
  globalThis.unsafeWindow = window;

  function post(message) {
    window.postMessage({ channel, direction: "to-extension", ...message }, location.origin);
  }

  globalThis.GM_getValue = (key, fallback) => {
    if (key === endpointKey) return config.endpoint || fallback;
    if (key === tokenKey) return config.hasToken ? managedTokenSentinel : "";
    if (key === strengthKey) return config.thinkingStrength || fallback;
    return fallback;
  };
  globalThis.GM_setValue = (key, value) => {
    if (key === strengthKey) {
      post({ type: "config:set-strength", thinkingStrength: String(value || "medium") });
    }
  };
  globalThis.GM_addStyle = (css) => {
    const style = document.createElement("style");
    style.textContent = String(css || "");
    (document.head || document.documentElement).appendChild(style);
    return style;
  };
  globalThis.GM_xmlhttpRequest = (details) => {
    const id = `gemhud-${Date.now()}-${sequence += 1}`;
    const timeout = Math.max(1000, Number(details.timeout || 160000));
    const timer = setTimeout(() => {
      pending.delete(id);
      if (typeof details.ontimeout === "function") details.ontimeout();
    }, timeout + 500);
    pending.set(id, { details, timer });
    post({
      type: "advisor:request",
      id,
      request: {
        method: details.method || "GET",
        url: details.url,
        body: details.data == null ? null : details.data,
        timeout,
      },
    });
    return { abort: () => {
      clearTimeout(timer);
      pending.delete(id);
      if (typeof details.onabort === "function") details.onabort();
    } };
  };

  window.addEventListener("message", (event) => {
    const message = event.data;
    if (event.source !== window
      || event.origin !== location.origin
      || !message
      || message.channel !== channel
      || message.direction !== "to-page") return;
    if (message.type === "config" && message.config) {
      config = {
        endpoint: String(message.config.endpoint || config.endpoint),
        hasToken: message.config.hasToken === true,
        enabled: message.config.enabled === true,
        thinkingStrength: String(message.config.thinkingStrength || "medium"),
      };
      globalThis.__GEMHUD_EXTENSION_ENABLED__ = config.enabled;
      if (!ready) {
        ready = true;
        if (config.enabled) window.dispatchEvent(new Event("gemhud-extension-config-ready"));
      }
      return;
    }
    if (message.type !== "advisor:response") return;
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    clearTimeout(entry.timer);
    if (!message.ok) {
      if (typeof entry.details.onerror === "function") {
        entry.details.onerror({ error: String(message.error || "request failed") });
      }
      return;
    }
    if (typeof entry.details.onload === "function") entry.details.onload(message.value);
  });

  post({ type: "config:request" });
})();
