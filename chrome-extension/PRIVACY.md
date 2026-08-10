# GemHUD D3 Advisor privacy notice

GemHUD D3 Advisor processes the current public game state visible on supported
Board Game Arena or Hullqin base-Splendor pages to display a move recommendation requested
from the Geminus inference API hosted on ZephyrLabs' Tencent Cloud server.

- Processing is disabled until the user explicitly enables it in extension
  settings.
- The extension reads only the supported page's public game state needed for
  the recommendation. It does not read passwords, cookies, private messages,
  payment information, or hidden game information.
- The public game state is sent over HTTPS only to
  `zephyrlabs.cloud/api/geminus/v1/infer`. The service processes it transiently
  to produce a recommendation and does not persist the request body. To enforce
  the three-suggestions-per-game limit, it persists only an HMAC-SHA256 game
  key, the used count, and an update timestamp; the raw platform game ID is not
  stored in the quota database.
- The enablement choice, thinking strength, and API token are stored in
  `chrome.storage.local`. The real token is never injected
  into the BGA or Hullqin page.
- No analytics, advertising, tracking, sale, or third-party sharing is used.
- Uninstalling the extension deletes its Chrome-managed local storage. The user
  can also clear the token or disable processing from extension settings.

For Chrome Web Store publication, this notice must also be hosted at a stable
public HTTPS URL and that URL must be entered in the Developer Dashboard.
