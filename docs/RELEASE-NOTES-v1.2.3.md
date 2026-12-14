# Onigiri Player v1.2.3

## English

### New Features & Improvements
- **Full Relaxation, Meditation & Workout Modes in LAN / Browser** (`app/browser.html`, `app/browser.js`, `app/style.css`, `app/server.cjs`, `app/main.cjs`, `app/studio.js`, `app/player.js`):
  - **Relaxation**: 10-channel ambient sound mixer, frequency tones (`174`–`963` Hz), Brainwave & Binaural Beats (`Pure`, `Binaural`, `Monaural`, `Pulse`), built-in scenes, and a local sleep timer directly in the browser.
  - **Meditation**: Animated breathing circle, selectable breathing patterns (`4-4`, `4-6`, `4-4-4-4`, `4-7-8`), background sound, and Web Audio bell timer.
  - **Workout**: 5 guided workout programs (`Core`, `Posture`, `Lower body`, `Full body`, `Quick 5-min`) with timer, progress bar, exercise plan, and Web Speech voice cues.
  - **Host Remote & Local A–B Repeat**: Switch host playback modes and control host workout sessions from LAN devices, plus A–B repeat in local browser playback.
  - **Per-Mode Settings Toggles**: Individually enable or disable Relaxation, Meditation, and Workout for LAN/browser in **Settings → General & display → LAN sharing** (enforced by both UI visibility and `/control` API permissions).
- **URL Input & YouTube Playback Improvements** (`app/index.html`, `app/desktop.css`, `app/player.js`, `app/main.cjs`, `app/preload.cjs`):
  - **Optional `https://` Prefix**: Enter URLs like `youtu.be/...` or `www.youtube.com/watch?v=...` without typing `https://`.
  - **1-Click Play from Clipboard**: Added **Play from clipboard** buttons on the empty stage, header file menu, and Open URL modal to immediately play copied YouTube or HTTPS media links.
  - **Overlap-Free YouTube Stage Controls**: During YouTube playback, the Open URL and Fullscreen stage buttons move to an auto-fading top-center pill so they no longer overlap YouTube's top-right player icons.
- **Bug Fixes**:
  - **Context Menu Stability** (`app/index.html`, `app/player.js`): Switched `#contextMenu` from `popover="auto"` to `popover="manual"` with pre-measured positioning, fixing menu instability/immediate dismissal when right-clicking Media tabs, library items, or queue items on macOS.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.2.3-SHA256SUMS.txt` attached to this release.
- Automated tests passed (83 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **LAN共有・ブラウザ表示にリラクゼーション・瞑想・筋トレを追加**（`app/browser.html`, `app/browser.js`, `app/style.css`, `app/server.cjs`, `app/main.cjs`, `app/studio.js`, `app/player.js`）:
  - **リラクゼーション**：10種類の環境音ミキサー、トーン周波数（`174`〜`963` Hz）、脳波・バイノーラルビート（Pure / Binaural / Monaural / Pulse）、シーン切替、スリープタイマーをブラウザ側で直接合成・再生できます。
  - **瞑想**：呼吸ガイド円・呼吸パターン（4-4 / 4-6 / 4-4-4-4 / 4-7-8）・背景音・Web Audio ベル付きタイマーを利用できます。
  - **筋トレ**：5種類のワークアウトコース（体幹 / 姿勢 / 下半身 / 全身 / 5分リセット）をタイマー・進捗バー・音声ガイド付きで実行できます。
  - **ホスト遠隔操作＆ローカル A–B リピート**：スマホ等からホストのモード切替や筋トレ操作を行えるようになり、ブラウザ再生での A–B リピートにも対応しました。
  - **設定でのオン／オフ切り替え**：「設定 → 全般・表示 → LAN共有」から、リラクゼーション／瞑想／筋トレを LAN・ブラウザ向けに個別にオン／オフできます（UI 表示とサーバー API 権限の両方で制御）。
- **URL入力・YouTube再生の使い勝手向上**（`app/index.html`, `app/desktop.css`, `app/player.js`, `app/main.cjs`, `app/preload.cjs`）:
  - **`https://` の省略に対応**：`youtu.be/...` や `www.youtube.com/watch?v=...` のように `https://` を省略して入力してもそのまま再生できるようになりました。
  - **クリップボードのリンクをワンクリック再生**：待機画面、ファイルメニュー、「URLを開く」ダイアログからクリップボード内の YouTube / メディア URL をワンクリックで再生開始できます。
  - **YouTube再生中のボタン重なり解消**：YouTube 再生中はステージ右上の「URLを開く」「全画面」ボタンを上部中央の半透明バーへ移動し、YouTube の右上コントロールと重ならないようにしました。
- **不具合修正**:
  - **右クリックメニューの安定化**（`app/index.html`, `app/player.js`）：`#contextMenu` を `popover="manual"` に変更し座標事前計測を行うことで、macOS で「ライブラリ」「プレイリスト」等の右クリックメニューがすぐ閉じてクリックしづらかった問題を解消しました。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.2.3-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（83件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
