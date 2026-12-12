# Onigiri Player v1.2.0

## English

### New Features
- **Brainwave & Binaural Beats + Session Ramping** (`app/brainwave-engine.js`, `app/ramping-scheduler.js`):
  - Independent FX-bypassed Bus B tone generator supporting **Pure**, **Binaural** (strict L/R `ChannelMergerNode(2)` separation), **Monaural**, and **Isochronic Pulse** modes with a `-6 dBFS` safety ceiling and `L/R Check`.
  - Added `-1 Oct` octave-down support for high carrier frequencies (`>= 741 Hz`), `Sine (Pure)` / `Warm (Soft)` tone shapes, `Soft` / `Sharp` pulse shapes, and click-free `cancelAndHoldAtTime` transitions.
  - **Session Ramping** with built-in presets (`Deep Meditation 20m`, `Quick Relax 10m`, `Focus 40Hz 25m`), **custom preset builder**, interactive seekable SVG timeline with phase labels, Meditation session sync, Relaxation scene persistence, and Music mode tuning/playback sync.
- **8-Mode Audio Visualizer & Fullscreen HUD** (`app/visualizer-engine.js`):
  - Added 8 real-time visualizer styles across **Music**, **Relaxation**, and **Meditation** modes: **Spectrum**, **Radial**, **Waveform / Lissajous**, **Fractal**, **VU Meter**, **Spectrogram**, **Cymatics (Chladni)**, and **3D Audio-Reactive**.
  - Click any visualizer canvas to expand it fullscreen; move the mouse to reveal a translucent auto-hiding HUD for switching visualizer styles, controlling playback, and adjusting volume.
- **Panic Hide (Boss Key)** (`app/player.js`, `app/studio.js`):
  - Assign any key (unassigned by default) in **Settings → General & display** to pause playback and switch to a hide screen (**Black**, **White**, **Clock**, **System Telemetry Dashboard**, **Custom Text**, or **Custom Image**). Press the same key again to restore and resume playback.
- **System Information Tab** (`app/main.cjs`, `app/studio.js`):
  - Added **Settings → System info** showing OS/runtime versions, CPU, memory usage, GPU/display details, and storage capacity with refresh and copy actions.
- **macOS Desktop Fixes**:
  - Normalized native macOS desktop button/control cursors (`cursor: default` on `darwin`) to eliminate arrow↔hand cursor flicker when moving the pointer.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.2.0-SHA256SUMS.txt` attached to this release.
- Automated tests passed (77 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **脳波・バイノーラルビート & 周波数ランピング**（`app/brainwave-engine.js`, `app/ramping-scheduler.js`）:
  - EQ・リバーブをバイパスして純粋な L/R 分離出力を行う **Pure / Binaural / Monaural / Pulse（アイソクロニック）** を実装（`-6 dBFS` 安全リミッター・`L/R Check` 付き）。
  - `741 Hz` 以上の `-1 Oct` 半減機能、`Sine (Pure)` / `Warm (Soft)` 音色切替、`Soft` / `Sharp` パルス切替、および `cancelAndHoldAtTime` によるクリックノイズレスな遷移に対応しました。
  - **周波数ランピング**（内蔵プリセット 3 種＋**カスタムプリセット作成・保存**、クリック／ドラッグでシーク可能なタイムライン、瞑想連動、リラクゼーションシーン保存、音楽モードの調律・再生連動）を実装しました。
- **8種類のオーディオビジュアライザー & 全画面 HUD**（`app/visualizer-engine.js`）:
  - **音楽・リラクゼーション・瞑想** の 3 モードすべてに **スペクトラム / 円形（ラジアル） / 波形・リサージュ / フラクタル幾何学 / VUメーター / スペクトログラム / サイマティクス / 3Dオーディオリアクティブ** の 8 種類を導入しました。
  - ビジュアライザーをクリックすると画面いっぱいに拡大表示され、マウスを動かすとスタイル変更・再生操作・音量調整ができる半透明 HUD が自動で表示されます。
- **強制退避機能**（`app/player.js`, `app/studio.js`）:
  - 「設定 → 全般・表示 → 強制退避」で任意のキー（初期状態は未割り当て）を設定可能。押すと再生を停止して退避画面（**黒画面 / 白画面 / 時計 / システム情報ダッシュボード / テキスト / 画像**）を即座に表示し、もう一度押すと元に戻り再生を再開します。
- **システム情報タブ**（`app/main.cjs`, `app/studio.js`）:
  - 「設定 → システム情報」で OS・CPU・GPU・メモリー使用量・ストレージ容量を確認・コピーできるようにしました。
- **macOS 版修正**:
  - macOS デスクトップ版のボタン・プルダウン類のカーソルをネイティブ準拠の `cursor: default` に統一し、カーソル移動時の矢印↔指のチラつきを解消しました。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.2.0-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（77件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
