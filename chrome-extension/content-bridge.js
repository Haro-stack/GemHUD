(() => {
  "use strict";
  const channel = "gemhud-extension-v1";

  function sendToPage(message) {
    window.postMessage({ channel, direction: "to-page", ...message }, location.origin);
  }

  async function sendToExtension(message) {
    const response = await chrome.runtime.sendMessage({ channel, ...message });
    if (!response || response.ok !== true) {
      throw new Error(response && response.error || "GemHUD extension service unavailable");
    }
    return response.value;
  }

  async function publishConfig() {
    const config = await sendToExtension({ type: "config:get" });
    sendToPage({ type: "config", config });
  }

  window.addEventListener("message", (event) => {
    const message = event.data;
    if (event.source !== window
      || event.origin !== location.origin
      || !message
      || message.channel !== channel
      || message.direction !== "to-extension") return;
    if (message.type === "config:request") {
      publishConfig().catch(() => {});
      return;
    }
    if (message.type === "config:set-strength") {
      sendToExtension({ type: message.type, thinkingStrength: message.thinkingStrength })
        .then((config) => sendToPage({ type: "config", config }))
        .catch(() => {});
      return;
    }
    if (message.type === "advisor:request" && typeof message.id === "string") {
      sendToExtension({ type: message.type, request: message.request }).then(
        (value) => sendToPage({ type: "advisor:response", id: message.id, ok: true, value }),
        (error) => sendToPage({
          type: "advisor:response",
          id: message.id,
          ok: false,
          error: String(error && error.message || error),
        }),
      );
    }
  });

  publishConfig().catch(() => {});
})();
