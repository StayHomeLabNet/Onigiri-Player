# Onigiri Player v1.3.2

## English

### New Features & Improvements
- **Expanded Built-in AutoEQ Headphone / IEM Database (98 Models)** (`app/sound-settings.js`):
  - Expanded from 18 to **98 built-in AutoEQ presets**, adding **46 Sony wired/wireless headphones and IEMs** (WH-750, MDR-ZX110NC, MDR-ZX110, MDR-ZX310, WH-CH720N/710N/700N/520/510, WH-XB910N/900N/700, WH-H910N/900N/800, WH-1000XM5/XM4/XM3/XM2, ULT WEAR, WF-1000XM5/XM4/XM3, WF-C700N/C500, LinkBuds S/L900, MDR-1AM2/1A/1R, MDR-7506/CD900ST/M1ST/MV1/MA900/Z7M2/Z1R, IER-M9/M7/Z1R, XBA-N3, MDR-EX800ST/EX155, MH755), JBL Wave Buds 2, Sennheiser, Audio-Technica, AKG, HIFIMAN, Moondrop, Bose, Shure, Apple, and more.
- **Refined Onigiri + Headphones App Icon & Effect Preset Sync** (`app/icon.png`, `app/icon.icns`, `app/icon.ico`, `app/sound-controls.js`):
  - Replaced the faceted app icon with the new **Onigiri + Orange-Accent Headphones** mark across macOS, Windows, and desktop UI.
  - Fixed `matchingEffectPreset()` array comparison so selecting an Effect Preset in Spatial & FX retains its preset name instead of reverting to `Manual / Custom`.
- **Meditation Mode Synchronization & Session Reliability** (`app/player.js`, `app/browser.js`, `app/index.html`, `app/desktop.css`, `app/style.css`):
  - **Accurate Breathing Circle Animation**: Separated `holdIn` (full-lung hold, stays expanded) from `holdOut` (empty-lung hold, stays contracted), skipped `0`-second holds, replaced fixed `3.8s`/`3.6s` CSS transitions with `requestAnimationFrame` cosine easing matched to each phase's exact duration, and added live per-phase countdown (`Breathe in · 4`).
  - **Session Duration & Live Sync**: Changing session minutes or clicking `+1 min` now preserves full-session breathing guide timing, works while paused or idle, and updates total completed minutes accurately.
  - **Cues, Pause, Fade & Scenes**: Fixed missing sound/voice cues on the initial breath and post-stillness closing transition, added explicit `Paused` state display, enabled `Focus` scene tone playback and music/tone fade-out, stopped music on session end, and brought `still10`/`sleep15` stage & fade parity to LAN sharing.
  - **Localization & Preset Detection**: Added `Bell at End` translation in `index.html` and matched saved settings against built-in presets on startup.
- **Relaxation & Workout Mode Overhaul + LAN Parity** (`app/player.js`, `app/browser.js`, `app/browser.html`, `app/index.html`, `app/brainwave-engine.js`, `app/ramping-scheduler.js`, `app/workout-guide.js`):
  - **Relaxation**: Fixed `Escape` restoration on the dimmed screen overlay, reset Session Ramping on sleep timer completion and `Off` / `Turn everything off`, added live ramping volume/mute/fade/tone-shape updates (`setLiveControls` / `updateControls`), enabled visualizers when playing music alone in Relaxation/Meditation, added custom scene deletion, and brought `L/R Check`, `Subtle`/`Normal` quick gain presets, custom scene save/delete, and interactive ramping graph seeking to LAN sharing.
  - **Workout**: Persisted `workoutPreset`, `workoutVoiceLevel`, and `workoutVoiceEnabled` across restarts; fixed the 10-second warning firing prematurely at `00:15` or ignoring mute/minimal voice settings; allowed Pause/Skip during TTS preparation; displayed distinct `Rest` / `Cool down` / `Paused` phases; enabled screen sleep prevention while working out; added `Space` / `→` / `Escape` keyboard controls; and localized all 5 plans (15 exercises) and 3D/2D guide controls into English.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.3.2-SHA256SUMS.txt` attached to this release.
- Automated tests passed (110 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **内蔵 AutoEQ ヘッドホン／イヤホンデータベースを98機種へ拡充**（`app/sound-settings.js`）:
  - 従来の18機種から **98機種** へ大幅拡充し、**Sony 46機種**（WH-750・MDR-ZX110NC・MDR-ZX110・MDR-ZX310・WH-CH720N/710N/700N/520/510・WH-XB910N/900N/700・WH-H910N/900N/800・WH-1000XM5/XM4/XM3/XM2・ULT WEAR・WF-1000XM5/XM4/XM3・WF-C700N/C500・LinkBuds S/L900・MDR-1AM2/1A/1R・MDR-7506/CD900ST/M1ST/MV1/MA900/Z7M2/Z1R・IER-M9/M7/Z1R・XBA-N3・MDR-EX800ST/EX155・MH755）をはじめ、JBL Wave Buds 2・Sennheiser・Audio-Technica・AKG・HIFIMAN・水月雨・Bose・Shure・Apple 等を多数追加しました。
- **おにぎり＋ヘッドホン新アプリアイコン刷新 ＆ エフェクトプリセット表示同期修正**（`app/icon.png`, `app/icon.icns`, `app/icon.ico`, `app/sound-controls.js`）:
  - 添付デザインに基づく滑らかな「おにぎり＋ヘッドホン」マークへ macOS / Windows / アプリ内アイコンを刷新しました。
  - 空間・エフェクトのプリセット選択時に配列項目の比較ずれで「手動設定 / カスタム」へ戻ってしまう不具合を修正しました。
- **瞑想モードの呼吸ガイド同期 ＆ セッション安定化**（`app/player.js`, `app/browser.js`, `app/index.html`, `app/desktop.css`, `app/style.css`）:
  - **呼吸ガイド円の動きと内容を完全一致**: 「吸った後の息止め（`holdIn`＝拡大維持）」と「吐いた後の息止め（`holdOut`＝収縮維持）」を分離し、固定秒数トランジションを廃止して `requestAnimationFrame`＋余弦イージングで各フェーズの実秒数にミリ秒単位で同期。円内にフェーズ残り秒数（例：`吸う · 4`）を表示するようにしました。
  - **時間変更・延長・一時停止・フェードの修正**: セッション時間変更や `+1分` 延長時に呼吸ガイドが途中で切れないよう連動し、開始直後・静坐明けの音声／音キュー漏れ、一時停止表示、シーン「集中」のトーン再生、終了時の音楽停止、LAN共有側の段階／フェード対応を修正しました。
- **リラクゼーション・筋トレモードの網羅修正 ＆ LAN共有機能同等化**（`app/player.js`, `app/browser.js`, `app/browser.html`, `app/index.html`, `app/brainwave-engine.js`, `app/ramping-scheduler.js`, `app/workout-guide.js`）:
  - **リラクゼーション**: 「画面を暗くする」中の `Escape` 解除を修正し、スリープ終了・`オフ/すべてオフ` 時にランピングも確実に停止。ランピング実行中の音量・消音・フェード・音色変更をリアルタイム反映させ、音楽のみ再生時のビジュアライザー表示、カスタムシーン削除、LAN共有での `L/R Check`・音量プリセット・シーン保存/削除・ランピンググラフシークを追加しました。
  - **筋トレ**: コース・音声レベル・音声ON/OFFの設定保存に対応し、音声ガイドOFF時の誤発話と `00:15` 時点の早鳴りズレを解消（`00:10` 前後で1回のみ発話）。音声準備中の一時停止／スキップ、`休憩` / `整理・ストレッチ` / `一時停止中` フェーズ表示、運動中のスリープ抑止、`Space` / `→` / `Escape` 操作、全5コース・15種目および3D/2D動作ガイドの英語翻訳に対応しました。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.3.2-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（110件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
