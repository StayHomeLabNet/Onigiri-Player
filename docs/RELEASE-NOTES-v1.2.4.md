# Onigiri Player v1.2.4

## English

### New Features & Improvements
- **Expanded Audio Effects, Filters & Presets** (`app/sound-settings.js`, `app/dsp-core.js`, `app/dsp.js`, `app/audio-engine.js`, `app/sound-controls.js`, `app/style.css`, `app/server.cjs`):
  - **12 Ten-Band EQ Presets**: Added `Bass boost`, `Late night`, `Podcast / Speech`, `Live`, and `Lo-Fi` alongside the original 7 presets.
  - **6 Effect Presets, A/B Compare & Reset**: Added one-click presets (`Cinema & dialog`, `Late night`, `Headphone comfort`, `Lo-Fi study`, `Club bass`, `Speech & study`), **A/B compare** (temporarily toggles Pure Direct without overwriting your settings), and **Reset effects** (resets filters while keeping your EQ settings).
  - **New Audio Effects & Filters** (available across Desktop, Browser, and LAN remote control):
    - **Tone & Clarity**: Bass Boost, Clear Voice, Warmth (analog saturation), De-Esser, High Smooth, Loudness.
    - **Space & Crossfeed**: Reverb type (`Room` / `Hall` / `Ambient`), Early Reflections, Crossfeed mode (`Close` / `Studio` / `Wide`).
    - **Dynamics & Routing**: Night Mode, Peak Guard, L/R Balance, Mono, Swap L/R, Center Focus, Phase Invert.
    - **Creative**: Lo-Fi (tape warmth/roll-off), Radio band-pass, Chorus, Auto-Pan.
- **Footer Transport Shuffle Button** (`app/index.html`, `app/desktop.css`, `app/player.js`):
  - Added a `#footerShuffle` icon button next to the Repeat button in the footer transport bar, synced with queue availability.
- **Library Tab Right-Click "Add all to queue"** (`app/player.js`):
  - Right-clicking the **Library** tab now includes **Add all to queue** to append all available library tracks to the playback queue.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.2.4-SHA256SUMS.txt` attached to this release.
- Automated tests passed (93 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **エフェクト・フィルター＆プリセットの大幅拡充**（`app/sound-settings.js`, `app/dsp-core.js`, `app/dsp.js`, `app/audio-engine.js`, `app/sound-controls.js`, `app/style.css`, `app/server.cjs`）:
  - **10バンドEQプリセットを12種に拡充**：従来の7種に `バスブースト` / `深夜` / `語学・ポッドキャスト` / `ライブ` / `Lo-Fi` の5種を追加しました。
  - **目的別エフェクトプリセット6種・A/B比較・一括リセット**：`映画・セリフ重視` / `深夜・小音量` / `ヘッドホン・聴き疲れ防止` / `Lo-Fi・作業用` / `クラブ・重低音` / `語学・ながら聴き` のプリセット、設定を壊さず一時的にバイパス確認できる **A/B比較**、EQを残したままフィルターだけ初期化する **エフェクトをリセット** を追加しました（デスクトップ版・ブラウザ版・LANホスト操作共通）。
  - **新エフェクト・フィルター**：
    - **音質・聴きやすさ**：低音ブースト、クリアボイス、ウォームス、ディエッサー、高域角丸め、ラウドネス。
    - **空間・クロスフィード**：残響タイプ（`Room` / `Hall` / `Ambient`）、初期反射、クロスフィードタイプ（`近め` / `標準` / `広め`）。
    - **ダイナミクス・定位**：ナイトモード、ピーク保護、左右バランス、モノラル、L/R入替、センター調整、位相反転。
    - **演出**：Lo-Fi（テープ感）、ラジオ風、コーラス、オートパン。
- **フッター再生バーにシャッフルアイコンを追加**（`app/index.html`, `app/desktop.css`, `app/player.js`）:
  - フッターのリピートボタンの隣にシャッフルアイコンボタン（`#footerShuffle`）を追加し、キューの曲数に応じて有効/無効が自動連動するようにしました。
- **ライブラリタブ右クリックに「すべてキューに追加」を追加**（`app/player.js`）:
  - メディアタブの「ライブラリ」右クリックメニューに **すべてキューに追加** を追加し、リンク切れ以外のライブラリ項目をまとめて再生キュー末尾へ追加できるようになりました。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.2.4-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（93件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
