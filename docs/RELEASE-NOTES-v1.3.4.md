# Onigiri Player v1.3.4

## English

### New Features & Improvements
- **LAN Browser Mirroring (`Mirror host`)** (`app/main.cjs`, `app/server.cjs`, `app/player.js`, `app/browser.html`, `app/browser.js`, `app/style.css`, `app/locales.js`):
  - Added **Server-Sent Events (`GET /events`)** and **`GET /state?mirror=1`** to push host playback changes immediately while enforcing per-device `sharedIds` access restrictions.
  - Added **Mirror host**, **Resync**, and **Mute audio** controls to the browser player so phones/tablets stay synchronized with the host's track, play/pause state, speed, and position.
  - Eliminated PC-to-phone clock skew jumps using server-computed `ageMs` + `seq` ordering + half-RTT adjustment, added host `seeked` event detection, guarded active buffering (`readyState < 3` / `seeking`), and used smooth hysteresis soft-sync (`±2%` above 400ms drift, locked within 120ms) to prevent audio stutter or re-buffering loops.
- **10-Second Seek Buttons in Advanced Mode** (`app/index.html`, `app/desktop.css`, `app/player.js`, `app/locales.js`):
  - Added **Seek back 10s (`↺ 10s`)** and **Seek forward 10s (`10s ↻`)** buttons next to Play/Pause in the desktop transport bar when the Control level is set to **Advanced** (automatically hidden in Simple, Standard, and Mini-player modes).

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.3.4-SHA256SUMS.txt` attached to this release.
- Automated tests passed (118 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **LAN共有 状態同期型ミラーリング（ホストと同期）**（`app/main.cjs`, `app/server.cjs`, `app/player.js`, `app/browser.html`, `app/browser.js`, `app/style.css`, `app/locales.js`）:
  - **SSE（`GET /events`）** と **`GET /state?mirror=1`** を追加し、端末ごとの共有範囲（`sharedIds`）制限を厳守したままホストの再生状態をリアルタイム配信できるようにしました。
  - スマホ／ブラウザ側に **「ホストと同期（Mirror host）」「位置を合わせる（Resync）」「消音（Mute audio）」** ボタンを追加し、PC と同じ曲・動画・再生／一時停止・再生速度・再生位置を同期表示できるようにしました。
  - サーバー側算出の経過時間 `ageMs`＋シーケンス番号 `seq`＋片道通信遅延補正により PC とスマホ間のシステム時計ズレによる誤シークを排除し、ホスト手動シーク検知（`seeked`）、バッファリング保護、ヒステリシス・ソフトシンク（`400ms` 超で `±2%` 微調整、`120ms` 以内で `1.00×` 固定）により途切れや飛びを抑えた滑らかな同期を実現しています。
- **拡張モード時の「10秒戻し」「10秒送り」ボタン**（`app/index.html`, `app/desktop.css`, `app/player.js`, `app/locales.js`）:
  - 表示モード（操作レベル）が **拡張（`advanced`）** のとき、トランスポートバーの再生ボタン両隣に **「↺ 10s（10秒戻し）」** と **「10s ↻（10秒送り）」** ボタンを表示するようにしました（シンプル／標準／ミニプレイヤー時は自動で非表示になります）。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.3.4-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（118件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
