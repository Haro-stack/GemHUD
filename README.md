# GemHUD

GemHUD 是一个只面向基础版《璀璨宝石》的 Chrome 扩展，支持 BGA 与 Hullqin。

它只读取当前玩家页面上可见的公开状态，提供三项功能：

- 在每张场上卡牌上显示“差多少币 / 最快多少 T”；这部分完全在浏览器本地计算，不消耗 AI 次数。
- 记住对局中曾经明牌预约的卡。
- 在 Hullqin 实际入座对局中按钮式请求 AI 建议，每局最多 3 次；BGA 只保留本地卡牌差额与明牌预约记忆，不接受 AI 推理请求。

仓库只包含 Chrome 扩展、构建脚本和测试。它不依赖 DinoBoard 仓库，也不包含 Python/Rust 本地 advisor。

## 安装

1. 从 [Releases](https://github.com/Haro-stack/GemHUD/releases) 下载最新的 `gemhud-chrome-extension-*.zip` 并解压。
2. 打开 Chrome 的 `chrome://extensions/`。
3. 开启右上角“开发者模式”。
4. 点击“加载已解压的扩展程序”，选择解压后的目录。
5. 点击 GemHUD 图标，填写腾讯云推理 API Token、选择思考强度并启用扩展。

![加载已解压扩展](docs/images/load-unpacked-extension.png)

## Hullqin 实测对局

下图来自 Hullqin 的真实基础版对局页面。截图使用本机随机玩家 `L7` 的实际入座视角：底部玩家标有“我”，GemHUD 也识别并绑定为 P2；不是旁观者页面。对手为与 aigym2 配置一致、仅为截图临时启动的 aigym3 Geminus 实例，截图完成后该临时实例已关闭。

![Hullqin 本机玩家视角实测](docs/images/hullqin-live-match.png)

## 本地验证与打包

```powershell
npm test
npm run build:extension
```

构建产物位于 `dist/`。Chrome Web Store 权限与隐私说明见 [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md) 和 [chrome-extension/PRIVACY.md](chrome-extension/PRIVACY.md)。

## 边界

- 仅支持基础版 Splendor。
- 只使用公开状态，不读取隐藏预约牌。
- 不自动点击、购买、预约或拿币。
- Hullqin AI 请求仅发送到固定 HTTPS API；服务端校验完整 Hullqin 牌库状态并以 HMAC 绑定对局与规范化状态。Token 保存在 Chrome 扩展私有存储中。

详见 [docs/FAIR_PLAY_AND_SCOPE.md](docs/FAIR_PLAY_AND_SCOPE.md)。

## 许可

本仓库的原创内容采用 [MITNC-1.0（MIT + NO CLAUDE）](LICENSE) 许可。第三方内容保留各自的许可。 已按 MIT 许可发布的旧版本保留原许可。
