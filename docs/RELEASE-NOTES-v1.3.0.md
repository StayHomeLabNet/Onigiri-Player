# Onigiri Player v1.3.0

## English

### New Features & Improvements
- **Signal Path Inspector & Precision Audio Meters** (`app/audio-engine.js`, `app/dsp-core.js`, `app/sound-controls.js`):
  - Live Signal Path chain showing active DSP stages and a **Bit-Transparent / Pure Direct** indicator when bypassed.
  - Real-time ITU-R BS.1770-4 **LUFS-M / LUFS-I**, **True Peak (dBTP)**, **DR / Crest Factor**, **L/R Phase Correlation**, and **Goniometer** inside the Sound & Tuning panel.
- **16-Band Parametric EQ (PEQ) & AutoEQ Import** (`app/sound-settings.js`, `app/audio-engine.js`, `app/sound-controls.js`):
  - Interactive frequency-response canvas with Pre-EQ / Post-EQ FFT spectrum overlay and draggable filter nodes.
  - Supports 7 filter types (`Peaking`, `Low-Shelf`, `High-Shelf`, `Notch`, `High-Pass`, `Low-Pass`, `All-Pass`), independent `Stereo` / `Mid` / `Side` / `Left` / `Right` channels, **Linear Phase FIR** convolution mode, and **AutoEQ / Equalizer APO (`.txt`)** import.
- **Precision Tuning Engine** (`app/dsp-core.js`, `app/player.js`, `app/index.html`):
  - **Auto A4 Pitch Detector** estimates the source recording's reference pitch from spectrum analysis and compensates automatically.
  - Added **0.1 Hz free tuning (`400.0–466.0 Hz`)**, **Semitone transpose (`±12`)**, historical presets (`415 Hz`, `430 Hz`, `432 Hz`, `435 Hz`, `442 Hz`, `443 Hz`, `C5 = 528 Hz`), **64-tap Kaiser Ultra Sinc** resampler mode, and **Formant Preservation**.
- **Custom IR Convolution, Crossfeed Models & Virtual Room** (`app/audio-engine.js`, `app/dsp-core.js`):
  - Load custom impulse response files (`.wav`, `.flac`, `.ogg`, `.mp3`) with wet/dry mix and pre-delay.
  - Added **BS2B**, **Jan Meier**, and **Chu Moy** crossfeed models (variable angle & cutoff) plus **Virtual Listening Room** (`Nearfield`, `Studio`, `Large`).
- **Mastering Dynamics & Harmonics** (`app/dsp-core.js`, `app/audio-engine.js`):
  - **Lookahead True-Peak Limiter** (1.5 ms lookahead + 4× oversampled ISP detection), **ISO 226 Dynamic Loudness**, **1×/2×/4× Oversampled Tube & Tape Harmonics**, and **De-clipper**.
- **Audiophile Comparison, Memory & UX** (`app/player.js`, `app/sound-controls.js`, `app/studio.js`, `app/index.html`):
  - Added **Gain-Matched A/B Compare**, **Blind ABX Test** dialog, **Per-Device Complete Sound Profile**, **Per-Track / Per-Album Sound & Tuning Memory**, **Delete Preset** button, **Auto-resume playback on launch** setting, and organized the Sound & Tuning rack into 3 clean sub-tabs (`EQ & Curve`, `Spatial & FX`, `Meters, IR & Mastering`).
- **macOS Bluetooth Media Keys & LAN Sharing Parity** (`app/main.cjs`, `app/player.js`, `app/server.cjs`, `app/browser.html`, `app/browser.js`):
  - Added global media key registration, `autoplay-policy=no-user-gesture-required`, and 10-second silent MediaSession priming for macOS `MPRemoteCommandCenter` / Bluetooth earphones.
  - Brought all new Sound & Tuning features (16-band PEQ, AutoEQ, custom Hz/semitone tuning, Auto A4, IR loader, meters, Signal Path) and a **Sleep Timer** to LAN sharing (`browser.html` / `browser.js` / `server.cjs`), and fixed a `tr` initialization order bug in `browser.js`.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.3.0-SHA256SUMS.txt` attached to this release.
- Automated tests passed (100 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **シグナルパス完全可視化 ＆ 高精度メーター**（`app/audio-engine.js`, `app/dsp-core.js`, `app/sound-controls.js`）:
  - 処理経路をリアルタイム表示し、無加工時は **Bit-Transparent / Pure Direct** バッジを点灯させます。
  - ITU-R BS.1770-4 準拠の **LUFS-M / LUFS-I**、**True Peak (dBTP)**、**DR / Crest Factor**、**L/R 位相相関**、**ゴニオメーター** を搭載しました。
- **16バンド・パラメトリックEQ（PEQ）＆ AutoEQ 読込**（`app/sound-settings.js`, `app/audio-engine.js`, `app/sound-controls.js`）:
  - Pre/Post FFT スペクトラムを重畳表示するインタラクティブ特性グラフを搭載。
  - 7種類のフィルター、`Stereo / Mid / Side / Left / Right` 独立処理、**Linear Phase FIR** モード、**AutoEQ / Equalizer APO（`.txt`）インポート** に対応しました。
- **調律（チューニング）エンジンの極致**（`app/dsp-core.js`, `app/player.js`, `app/index.html`）:
  - **音源の基準ピッチ自動検出（Auto A4 Detector）**、**0.1 Hz 自由調律（400.0〜466.0 Hz）**、**半音移調（±12）**、歴史的音律プリセット（`415 / 430 / 432 / 435 / 442 / 443 Hz / C5=528 Hz`）、**64-tap Kaiser Ultra Sinc リサンプラー**、**フォルマント維持** を実装しました。
- **カスタムIRローダー ＆ 本格クロスフィード・仮想ルーム**（`app/audio-engine.js`, `app/dsp-core.js`）:
  - `.wav` / `.flac` 等のカスタム IR 読込（ミックス・プリディレイ調整）、**BS2B / Jan Meier / Chu Moy** クロスフィード方式、**仮想リスニングルーム（Nearfield / Studio / Large）** を追加しました。
- **マスタリング品質のダイナミクス・倍音・聴感補正**（`app/dsp-core.js`, `app/audio-engine.js`）:
  - **ルックアヘッド True-Peak リミッター**、**ISO 226 音量連動ダイナミックラウドネス**、**1×/2×/4× オーバーサンプリング真空管（偶数次）/テープ（奇数次）倍音**、**デクリッパー** を実装しました。
- **比較・記憶・操作性改善**（`app/player.js`, `app/sound-controls.js`, `app/studio.js`, `app/index.html`）:
  - **音量一致（Gain-Matched）A/B 比較**、**ブラインド ABX テスト**、**出力デバイス別プロファイル記憶**、**曲別 / アルバム別 音質・調律記憶**、**プリセット削除ボタン**、**起動時に前回の続きを自動再生** オプションを追加し、音響・調律ラックを3つのサブタブ（`EQ・特性` / `空間・エフェクト` / `計測・IR・マスタリング`）に整理しました。
- **Bluetooth イヤホン連携 ＆ LAN共有の完全対応**（`app/main.cjs`, `app/player.js`, `app/server.cjs`, `app/browser.html`, `app/browser.js`）:
  - `autoplay-policy=no-user-gesture-required`、グローバルメディアキー、10秒無音プライミングによる macOS `MPRemoteCommandCenter` 登録を追加しました。
  - LAN共有（ブラウザローカル再生・ホスト遠隔操作）でも16バンドPEQ・AutoEQ・自由調律・カスタムIR・メーター・シグナルパスを利用可能にし、`この端末で再生` 画面にも **スリープタイマー** を追加しました。あわせて `browser.js` の `tr` 初期化順による表示不具合を修正しました。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.3.0-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（100件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
