import { normalizeExtensionConfig } from "./bridge-core.mjs";

const storageKey = "gemhudConfig";
const endpoint = document.querySelector("#endpoint");
const token = document.querySelector("#token");
const strength = document.querySelector("#strength");
const enabled = document.querySelector("#enabled");
const status = document.querySelector("#status");

async function load() {
  const stored = await chrome.storage.local.get(storageKey);
  const config = normalizeExtensionConfig(stored[storageKey]);
  endpoint.value = config.endpoint;
  token.value = config.token;
  enabled.checked = config.enabled;
  strength.value = config.thinkingStrength;
}

document.querySelector("#save").addEventListener("click", async () => {
  const raw = {
    endpoint: endpoint.value.trim(),
    token: token.value.trim(),
    enabled: enabled.checked,
    thinkingStrength: strength.value,
  };
  const config = normalizeExtensionConfig(raw);
  if (raw.token && !config.token) {
    status.textContent = "Token 格式不正确。";
    return;
  }
  await chrome.storage.local.set({ [storageKey]: config });
  status.textContent = "已保存。刷新 BGA 对局页面后生效。";
});

load().catch((error) => { status.textContent = `读取配置失败：${error.message}`; });
