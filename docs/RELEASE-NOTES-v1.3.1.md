# Onigiri Player v1.3.1

## English

### New Features & Improvements
- **HQPlayer-Style Upsampling, Digital Filters & Noise-Shaped Dither** (`app/dsp-core.js`, `app/dsp.js`, `app/sound-settings.js`):
  - **Integer Upsampling (`Off / 2× / 4×`)** with `AudioContext` rate scaling and polyphase FIR filtering.
  - **Selectable Digital Filters**: `Linear Phase (Sharp)`, `Linear Phase (Slow)`, `Minimum Phase` (zero pre-ringing), and `Apodizing`.
  - **TPDF Dithering & Psychoacoustic Noise Shaping** (`16 / 20 / 24-bit`).
- **Dynamic EQ, Multiband Dynamics, Bass Mono, Transient & Resonance Control** (`app/dsp-core.js`, `app/audio-engine.js`, `app/sound-controls.js`):
  - **Dynamic PEQ**: Per-band `Dyn` toggle, `Threshold (-60..0 dB)`, and `Range (-12..+12 dB)`.
  - **3-Band Multiband Dynamics** (compression & upward expansion), **Linkwitz-Riley 24 dB/oct Bass Mono Maker** (`50–250 Hz`), **Transient Shaper** (Attack / Sustain), **Soothe-style Dynamic Resonance Suppressor** (`2.6–8.8 kHz`), **4-Band Multiband Stereo Imager** (`Low / Mid / High / Air`), and **Target LUFS Auto-Leveler** (`-14 / -16 / -18 / -23 LUFS`).
- **Built-in AutoEQ Headphone DB, Hearing Calibration, Room EQ & Diagnostics** (`app/sound-settings.js`, `app/sound-controls.js`, `app/audio-engine.js`):
  - **18 Built-in AutoEQ Headphone / IEM Presets** with instant search and 1-click apply.
  - **L/R Personal Hearing Calibration** (`250 Hz–8 kHz` test-tone wizard + independent L/R sliders with live dB readouts).
  - **Room EQ Microphone Sweep Wizard** (`20 Hz–20 kHz` sweep generating inverse room-mode PEQ bands), **0.01 ms L/R Time Alignment**, **5 Built-in Studio IR Presets**, **Precision Binaural Room** (head circumference ITD, speaker distance, absorption), **Harmonic Resonator**, and **Audio Diagnostic Signal Generator**.
- **Interactive DSP Chain, Analyzers, Gear Profiles & UI Overhaul** (`app/sound-controls.js`, `app/player.js`, `app/browser.js`, `app/desktop.css`, `app/style.css`):
  - Drag-and-drop / `◀▶` **DSP Signal Chain Reordering** and **Parallel Dry/Wet Mix** (`Parallel Comp Mix` & `Parallel Harmonics Mix`).
  - **Hi-Res Spectrogram**, **Clipping & DR History**, and **A4 Pitch Timeline** with 1-click apply.
  - **Gear / Environment Sound Profiles** (`🎧 Gear / Env`): Save and switch sound-only profiles for headphones/speakers without changing playback speed, synced across Desktop and LAN sharing.
  - **3-State Side Panel** (`Open → Full-Width 2-Column Studio Console → Hidden`), 4 grouped Spatial & FX cards with inline toggles, 8-column PEQ alignment + mobile quick-gain bar, sub-tab active count badges, double-click per-slider reset, **LAN Varispeed tuning**, and **14 new custom shortcut actions**.
- **Security & Stability Fixes** (`app/server.cjs`, `app/main.cjs`, `app/dsp-core.js`, `app/sound-controls.js`, `app/player.js`, `app/browser.js`):
  - Blocked prototype-pollution keys (`__proto__`, `constructor`, `prototype`) in preset/gear profile handlers and restricted `gearProfile` mutations on scoped LAN devices.
  - Fixed `Content-Length` validation in `server.cjs` (`>10 KB` payloads up to `32 KB`), eliminated Target LUFS feedback oscillation via feed-forward pre-gain tracking, added low-sample-rate Nyquist guards, and ensured modal cleanup on `Escape` / backdrop click.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.3.1-SHA256SUMS.txt` attached to this release.
- Automated tests passed (105 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **HQPlayer 的 整数倍アップサンプリング ＆ デジタルフィルター ＆ ディザリング**（`app/dsp-core.js`, `app/dsp.js`, `app/sound-settings.js`）:
  - **整数倍アップサンプリング（Off / 2× / 4×）**、**デジタルフィルター特性（Linear Sharp / Linear Slow / Minimum Phase / Apodizing）**、**TPDF ディザ ＆ 聴感ノイズシェーピング（16 / 20 / 24-bit）** を実装しました。
- **ダイナミックEQ・マルチバンド・トランジェント・共鳴除去・4帯域イメージャー・目標LUFS**（`app/dsp-core.js`, `app/audio-engine.js`, `app/sound-controls.js`）:
  - 各PEQバンドの **ダイナミックEQ（`Dyn` / `Threshold` / `Range`）**、**3バンド・マルチバンドダイナミクス**、**Linkwitz-Riley 24dB/oct ベース・モノラル化**、**トランジェント・シェイパー（Attack / Sustain）**、**Soothe風 動的レゾナンス除去**、**4帯域ステレオイメージャー（Low / Mid / High / Air）**、**目標LUFSオートレベラー（-14 / -16 / -18 / -23 LUFS）** を搭載しました。
- **内蔵AutoEQデータベース・聴力キャリブレーション・Room EQ・診断テストベンチ**（`app/sound-settings.js`, `app/sound-controls.js`, `app/audio-engine.js`）:
  - **人気ヘッドホン／イヤホン18機種のAutoEQ補正を内蔵検索**、**左右別・簡易聴力キャリブレーション**、**Room EQ マイク音響測定ウィザード**、**0.01ms L/R タイムアライメント**、**内蔵スタジオIR 5種**、**精密バイノーラル（頭囲・スピーカー距離・壁吸音率）**、**倍音レゾネーター**、**診断テスト信号ベンチ** を追加しました。
- **DSPチェーン並替・音響解析・機器プロファイル・UI/UX全面整理**（`app/sound-controls.js`, `app/player.js`, `app/browser.js`, `app/desktop.css`, `app/style.css`）:
  - **DSP処理順序のドラッグ＆ドロップ／`◀▶`並替** と **パラレルDry/Wetミックス**、**ハイレゾスペクトログラム／DR・クリップ推移／A4ピッチ推移（ワンクリック調律適用）** を追加しました。
  - **🎧 機器・環境プロファイル**（再生速度を変えずに音響設定のみを名前付き保存・即座に切替、LAN共有と同期）を追加しました。
  - **右パネル3段階切替（通常 → 画面いっぱい2カラムスタジオコンソール → 非表示）**、空間・エフェクトの4グループ整理＆ON/OFFトグル統合、PEQ列ヘッダー＆モバイルクイックバー、サブタブ有効数バッジ、スライダーダブルクリック初期化、**LAN共有でのVarispeed調律対応**、**カスタムショートカット14項目追加** を実装しました。
- **セキュリティ強化 ＆ バグ修正**（`app/server.cjs`, `app/main.cjs`, `app/dsp-core.js`, `app/sound-controls.js`, `app/player.js`, `app/browser.js`）:
  - プリセット／機器プロファイルのプロトタイプ汚染対策、曲制限付きLAN端末の権限境界強化、`10KB`超JSONペイロード受信修正、目標LUFSのフィードフォワード化による発振防止、低サンプルレートNyquist保護、モーダルクローズ時の確実なリソース解放を行いました。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.3.1-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（105件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
