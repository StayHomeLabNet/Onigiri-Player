# Onigiri Player v1.2.5

## English

### New Features & Improvements
- **Global Panic Keys (Works When Inactive)** (`app/main.cjs`, `app/preload.cjs`, `app/player.js`, `app/studio.js`):
  - Register OS-wide global shortcuts (modifier+key combinations or `F1`–`F24`) in **Settings → Shortcuts & panic** so you can trigger Panic Hide / Restore even when Onigiri Player is not focused.
  - Includes a single-key guard to prevent blocking normal typing in other apps, automatic cleanup on quit, and conflict feedback if another app already owns the shortcut.
- **Custom One-Key Shortcuts (42 Actions)** (`app/player.js`, `app/studio.js`):
  - Assign custom keys (multiple per action) across three categories:
    - **Playback & queue**: Cycle repeat, Toggle shuffle, Toggle speed (`1× ⇄ last non-1× speed`), Speed -0.1× / +0.1×, Previous, Next, Stop, Seek ±10s, Volume ±5%, Mute, A–B repeat, Favorite.
    - **Sound & tuning**: Cycle tuning (`Original → 432Hz → 528Hz`), Toggle A4 = 432 Hz, Toggle C5 = 528 Hz, Reset tuning, Cycle output profile, Toggle sound effects, Toggle Pure Direct, Reset audio effects, Toggle ambience master, Toggle brainwave tone, Toggle Smart Speed, Toggle loudness normalization, Toggle visualizer.
    - **Subtitles, view & other**: Toggle subtitles, Toggle shadowing mode, Toggle mini player, Toggle side panel, Toggle fullscreen, Toggle PiP, Screenshot, Command palette, Start/cancel sleep timer, Switch modes (`Video` / `Music` / `Relaxation` / `Meditation` / `Workout`).
  - Custom bindings take priority over built-in shortcuts and appear automatically in the `?` shortcuts dialog.
- **Dedicated "Shortcuts & panic" Settings Tab** (`app/studio.js`, `app/desktop.css`):
  - Moved Panic Hide and Custom Shortcuts into a dedicated **Shortcuts & panic** tab with compact single-row key editors, duplicate-key warnings, a Clear all button, and a collapsible built-in shortcuts reference.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.2.5-SHA256SUMS.txt` attached to this release.
- Automated tests passed (97 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **グローバル退避キー（アプリ非アクティブ時も有効）**（`app/main.cjs`, `app/preload.cjs`, `app/player.js`, `app/studio.js`）:
  - **設定 → ショートカット・退避** から、Onigiri Player が非アクティブな状態でも強制退避／復帰を実行できるグローバルショートカット（修飾キー＋キー または `F1`〜`F24`）を登録できるようになりました。
  - 他アプリの通常入力を妨げない単体文字キー防止ガード、終了時の自動解除、他アプリとの競合通知を備えています。
- **カスタムショートカット（ワンキー割り当て・全42項目）**（`app/player.js`, `app/studio.js`）:
  - 以下の3カテゴリ・全42項目に好みのキー（複数登録可）を割り当てられます（初期ショートカットと重複した場合はカスタム設定が優先され、`?` の一覧にも自動表示されます）：
    - **再生・選曲**: リピート切替 / シャッフル切替 / 再生速度切替（`1× ⇄ 前回の1×以外の速度`）/ 再生速度 ±0.1× / 前へ / 次へ / 停止 / 10秒戻す・送る / 音量 ±5% / ミュート / A–Bリピート / お気に入り。
    - **調律・音響**: 調律切替（オリジナル → 432Hz → 528Hz）/ 432Hzトグル / 528Hzトグル / 調律リセット / 出力プロファイル切替 / 音響エフェクト オン・オフ / Pure Direct / エフェクトリセット / 環境音マスター オン・オフ / 脳波トーン オン・オフ / スマートスピード / 音量正規化 / ビジュアライザー表示。
    - **字幕・表示・その他**: 字幕オン・オフ / シャドーイングモード / ミニプレイヤー / 右パネル / 全画面 / PiP / スクリーンショット / コマンドパレット / スリープタイマー / モード切替（動画・音楽・リラクゼーション・瞑想・筋トレ）。
- **設定画面「ショートカット・退避」タブの新設と整理**（`app/studio.js`, `app/desktop.css`）:
  - 「全般・表示」から分離して専用タブに整理し、コンパクトな1行リスト、キー重複警告、一括解除ボタン、組み込みショートカット一覧（折りたたみ）を追加しました。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.2.5-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（97件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
