# Onigiri Player v1.1.2

## English

### Audio quality and tuning

- Replaced the phase-vocoder pitch shifter with a stereo phase-locked WSOLA + 4-point Catmull-Rom cubic resampler in `OnigiriDSPCore`, eliminating metallic/comb-filtering artifacts and transient smearing when tuning to `A4 = 432 Hz` or `C5 = 528 Hz`.
- Fixed the `C5 = 528 Hz` preset cent calculation (`+15.641287` cents) and added a **Reset sound and playback** button in Sound and tuning (preserving volume, playback positions, library, and saved presets).

### Library, playlists, and playback UX

- Added right-click context menus to the **Library**, **Current queue**, **Playlists**, and **History** navigation buttons (including quick actions such as Clear library, Clear queue, Clear playlists, and Clear history).
- Added a resume-playback choice dialog (**Play from beginning** vs. **Resume**) when manually starting a file with a saved playback position.
- Added playlist membership badges in the Library view and a confirmation warning before removing a file that belongs to one or more playlists.

### Help, licensing, and documentation

- Updated Help → Online Manual to open `https://stayhomelab.net/help/onigiri-player/` for Japanese UI and `https://stayhomelab.net/en/help/onigiri-player/` for all other UI languages.
- Added the [MIT License](LICENSE) (`Copyright (c) 2026 StayHomeLabNet`).

### Downloads and verification

- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.1.2-SHA256SUMS.txt` attached to this release.
- Automated tests passed (69 passed, 6 environment-dependent tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included. Optional voice engines and models are installed separately.

## 日本語

### 音質・調律の改善

- `OnigiriDSPCore` のピッチシフターを、ステレオ位相連動 WSOLA ＋ 4点 Catmull-Rom 3次補間リサンプラーへ刷新し、`A4 = 432 Hz` および `C5 = 528 Hz` 調律時の金属的な位相崩れや音質劣化を解消しました。
- `C5 = 528 Hz` のプリセット値（`+15.641287` セント）を修正し、「音響・調律」パネルに **「音響・再生設定を初期化」** ボタンを追加しました（音量・再生位置・ライブラリ・保存済みプリセットは保持します）。

### ライブラリ・プレイリスト・再生操作の強化

- **「ライブラリ」「再生キュー」「プレイリスト」「履歴」** の各ボタンに右クリックメニューを追加しました（ライブラリをクリア、キューを消去、プレイリストをクリア、履歴を消去など）。
- 前回途中で停止していたファイルを再生する際、**「はじめから再生」** か **「続きから再生」** かを選択できるダイアログを追加しました。
- ライブラリ表示時にプレイリストへ含まれるファイルへ所属バッジを表示し、プレイリストに含まれるファイルをライブラリから削除する際は確認アラートを出すようにしました。

### ヘルプ・ライセンス・その他

- メニューバー「ヘルプ → オンラインマニュアル」の遷移先を、日本語UI時は `https://stayhomelab.net/help/onigiri-player/`、それ以外のUI時は `https://stayhomelab.net/en/help/onigiri-player/` に変更しました。
- リポジトリのライセンスを [MIT License](LICENSE)（`Copyright (c) 2026 StayHomeLabNet`）に設定しました。

### 配布物と検証

- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.1.2-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（69件成功、環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。音声合成エンジン・モデルは別途導入が必要です。
