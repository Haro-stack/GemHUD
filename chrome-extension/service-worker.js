import {
  assertExtensionEnabled,
  normalizeExtensionConfig,
  publicExtensionConfig,
  validateAdvisorRequest,
} from "./bridge-core.mjs";

const STORAGE_KEY = "gemhudConfig";

async function readConfig() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return normalizeExtensionConfig(stored[STORAGE_KEY]);
}

async function writeConfig(patch) {
  const current = await readConfig();
  const next = normalizeExtensionConfig({ ...current, ...patch });
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return publicExtensionConfig(next);
}

async function advisorRequest(payload, sender) {
  const request = validateAdvisorRequest(payload, { pageUrl: sender.url });
  const config = await readConfig();
  assertExtensionEnabled(config);
  if (!config.token) throw new Error("GemHUD advisor token is not configured");
  const controller = new AbortController();
  const timeoutMs = Math.min(180000, Math.max(1000, Number(payload.timeout || 160000)));
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(request.url, {
      method: request.method,
      body: request.body,
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${config.token}`,
      },
      signal: controller.signal,
    });
    return {
      status: response.status,
      responseText: await response.text(),
    };
  } finally {
    clearTimeout(timer);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !message || message.channel !== "gemhud-extension-v1") {
    return false;
  }
  (async () => {
    if (message.type === "config:get") return publicExtensionConfig(await readConfig());
    if (message.type === "config:set-strength") return writeConfig({ thinkingStrength: message.thinkingStrength });
    if (message.type === "advisor:request") return advisorRequest(message.request, sender);
    throw new Error("unknown GemHUD extension message");
  })().then(
    (value) => sendResponse({ ok: true, value }),
    (error) => sendResponse({ ok: false, error: String(error && error.message || error) }),
  );
  return true;
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
