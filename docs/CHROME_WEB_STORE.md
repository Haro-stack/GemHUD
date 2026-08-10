# GemHUD Chrome Web Store submission notes

## Current assessment

The MV3 package is technically suitable for Chrome Web Store submission. A
submission should remain Private or Unlisted until listing assets and a
reviewer API token are ready.

All Web Store visibility levels are reviewed against the same policies. The
submitted ZIP contains all browser-executed logic, requests only `storage` and
access only to the pinned ZephyrLabs HTTPS host, and does not use remotely
hosted code. Ordinary BGA and Hullqin pages
are recommendation-only; execution controls exist only on BGA Studio.

## Required dashboard and listing work

1. Register or use a Chrome Web Store developer account.
2. Upload the newest `dist/gemhud-chrome-extension-*.zip`.
3. Host `chrome-extension/PRIVACY.md` at a stable public HTTPS URL and enter
   that URL in the dashboard.
4. Disclose that the extension reads the current supported BGA or Hullqin
   page's public game state only after explicit opt-in and sends it only to the
   ZephyrLabs inference API over HTTPS. Suggestions are manual-only and limited
   to three per game by a server-side HMAC-keyed counter.
5. Provide at least one accurate screenshot and the required promotional/listing
   images. Do not describe production auto-play: it is not available.
6. Give reviewers a valid API token and a supported test table so the package
   can be exercised during review.
7. State prominently that production use is limited to private/unrated games
   where external analysis is allowed.

## Suggested single-purpose description

> GemHUD displays move recommendations for two-player base Splendor by reading
> the public state visible in the current BGA or Hullqin tab and sending that
> state to the Geminus inference API over HTTPS. It does not read hidden game
> information or automate moves on production tables.

## Source-code confidentiality

A CRX is a signed delivery archive, not an encrypted executable. Anyone who can
install it can recover its JavaScript. Chrome Web Store policy permits ordinary
minification but prohibits obfuscation or concealed functionality. Keep secret
logic, model weights, and inference implementation in the server API; the
extension remains an inspectable JavaScript thin client.

On Windows and macOS, a self-hosted CRX cannot be installed normally outside
the Chrome Web Store. It requires a managed enterprise policy. For personal
development, use **Load unpacked**. On Linux, externally hosted/local CRX
installation is supported.
