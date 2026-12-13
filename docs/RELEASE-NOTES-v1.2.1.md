# Onigiri Player v1.2.1

## English

### New Features & Improvements
- **New Local Voice Guidance (TTS) Engines** (`app/tts.cjs`, `app/tts-install.cjs`, `app/studio.js`):
  - **VOICEVOX** (`http://127.0.0.1:50021`) & **AivisSpeech** (`http://127.0.0.1:10101`): Automatic detection and speech synthesis via local VOICEVOX-compatible REST APIs (`/speakers`, `/audio_query`, `/synthesis`).
  - **COEIROINK v2** (`http://127.0.0.1:50032`): Automatic detection and synthesis via local `/v1/speakers` and `/v1/synthesis` endpoints.
  - **Kokoro**: Lightweight neural TTS (`kokoro` + `soundfile` + `misaki[ja,en]`) for Japanese and English via a persistent Python worker and one-click installer in **Settings → Voice guidance**.
- **Bug Fixes**:
  - **Media Queue & History Context Menu** (`app/player.js`): Fixed a scoping bug where right-clicking **Current queue → Clear queue** or **History → Clear history** (as well as Shuffle and Save queue) threw `ReferenceError: actions is not defined`.
  - **macOS Hover / Redraw Flicker** (`scripts/build-mac-windows.sh`, `app/desktop.css`): Switched the Electron runtime to **`44.12.2`** and normalized macOS UI `user-select: none; cursor: default;` rules, eliminating hover border/cursor flickering on macOS.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.2.1-SHA256SUMS.txt` attached to this release.
- Automated tests passed (79 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **音声ガイド（TTS）のローカルエンジン追加**（`app/tts.cjs`, `app/tts-install.cjs`, `app/studio.js`）:
  - **VOICEVOX**（`127.0.0.1:50021`）および **AivisSpeech**（`127.0.0.1:10101`）：ローカル REST API（`/speakers` → `/audio_query` → `/synthesis`）による自動検出と音声合成に対応しました。
  - **COEIROINK v2**（`127.0.0.1:50032`）：ローカル REST API（`/v1/speakers` / `/v1/synthesis`）による自動検出と音声合成に対応しました。
  - **Kokoro**：日英対応の超軽量・高速なニューラル音声合成（`kokoro` + `soundfile` + `misaki[ja,en]`）を常駐ワーカー＋「設定 → 音声ガイド」からの自動導入に対応しました。
- **不具合修正**:
  - **再生キュー・履歴の右クリック消去**（`app/player.js`）：`actions` のスコープ誤りにより、再生キューの「消去」「シャッフル」「キューを保存」および履歴の「履歴を消去」が動作しなかった問題を修正しました。
  - **macOS ホバー時のチラつき解消**（`scripts/build-mac-windows.sh`, `app/desktop.css`）：Electron ランタイムを **`44.12.2`** へ切り替え、macOS デスクトップ UI の `user-select: none; cursor: default;` を整備したことで、ホバー時の点滅・チラつきを解消しました。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.2.1-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（79件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
