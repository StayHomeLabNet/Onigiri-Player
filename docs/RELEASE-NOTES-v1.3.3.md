# Onigiri Player v1.3.3

## English

### New Features & Improvements
- **DLNA / UPnP Media Server Playback** (`app/dlna.cjs`, `app/server.cjs`, `app/media-tools.cjs`, `app/main.cjs`, `app/player.js`):
  - Zero-dependency SSDP discovery (`239.255.255.250:1900`) and UPnP `ContentDirectory:1` SOAP `Browse` client with an interactive server/folder browser in the **Open** menu and Command Palette (`Cmd/Ctrl + K`).
  - Clicking **Play** on any DLNA item immediately adds and starts playback via `enqueue()`, backed by a `Range`-capable HTTP proxy with SSRF protection (restricting targets to LAN/private/loopback HTTP addresses) and FFmpeg transcoding support (`probe` / `createConverter`).
- **SMB Network Share Integration (OS Mount / UNC)** (`app/smb.cjs`, `app/main.cjs`, `app/player.js`):
  - Connect to `smb://host/share` URLs or `\\host\share` UNC paths using OS-native file sharing (`osascript` / `mount` detection on macOS, `net use` / UNC on Windows, `gio mount` / GVFS on Linux), list already-mounted shares, register shares as watched folders, and mask passwords in error messages.
- **LAN Browser Sharing Parity for DLNA & SMB** (`app/browser.html`, `app/browser.js`, `app/server.cjs`, `app/style.css`, `app/locales.js`):
  - Host-controlled LAN browser sessions (`control: true`) now expose **📡 DLNA / UPnP** and **🖧 SMB share** panels directly above the shared library to discover servers, browse folders, connect shares, and stream immediately with full AutoEQ, tuning, and visualizer support. Restricted guest devices without `control` permission receive `403`.
  - Shared library items from DLNA/SMB display `DLNA` / `SMB` badges and support filtering by source type or server/folder name.
- **Updated SVG App Icon & LAN Empty-State Fix** (`app/icon.svg`, `app/icon.png`, `app/icon.icns`, `app/icon.ico`, `app/style.css`):
  - Updated all desktop, macOS, Windows, and LAN sharing icons from the refined `app/icon.svg` master, and scoped `.stage img:not(.mark)` so the LAN empty-state icon no longer overlaps the placeholder text.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.3.3-SHA256SUMS.txt` attached to this release.
- Automated tests passed (117 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **DLNA / UPnP メディアサーバー再生**（`app/dlna.cjs`, `app/server.cjs`, `app/media-tools.cjs`, `app/main.cjs`, `app/player.js`）:
  - 外部依存なしの SSDP 自動検出（`239.255.255.250:1900`）および UPnP `ContentDirectory:1` SOAP `Browse` クライアントを実装し、「開く」メニューやコマンドパレット（`Cmd/Ctrl + K`）から LAN 内の NAS / メディアサーバーを階層ブラウズできるようになりました。
  - 各メディア右側の「再生」ボタンから即座にキューへ追加して再生を開始し、SSRF ガード付き `Range` 対応 HTTP プロキシおよび FFmpeg 変換パイプライン経由で AutoEQ・432Hz/528Hz 調律・A–Bリピート等をそのまま利用できます。
- **SMB 共有フォルダ連携（OS マウント／UNC パス方式）**（`app/smb.cjs`, `app/main.cjs`, `app/player.js`）:
  - `smb://host/share` および `\\host\share` 形式の入力に対応し、OS 標準の共有機能（macOS: `osascript`＋`mount` 検出 / Windows: `net use`＋UNC / Linux: `gio mount`＋GVFS）で接続・監視フォルダ登録を行えます（エラー時のパスワードマスク処理付き）。
- **LAN 共有ブラウザ版の DLNA / SMB 対応 ＆ バッジ表示**（`app/browser.html`, `app/browser.js`, `app/server.cjs`, `app/style.css`, `app/locales.js`）:
  - ホスト操作権限（`control`）を持つ LAN ブラウザ端末の共有ライブラリ上に **📡 DLNA / UPnP** と **🖧 SMB 共有** パネルを追加し、ブラウザ上からもサーバー検索・SMB 接続・共有追加＆即再生ができるようになりました（権限のない端末からは `403` で拒否）。共有ライブラリ一覧には `DLNA` / `SMB` バッジが表示され、絞り込み検索にも対応しています。
- **新 SVG アイコン刷新 ＆ LAN 待機画面レイアウト修正**（`app/icon.svg`, `app/icon.png`, `app/icon.icns`, `app/icon.ico`, `app/style.css`）:
  - 滑らかな新 SVG デザインをデスクトップ・macOS・Windows・LAN 共有のすべてに適用し、LAN 共有待機画面でアイコンとテキストが重なっていた問題を修正しました。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.3.3-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（117件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
