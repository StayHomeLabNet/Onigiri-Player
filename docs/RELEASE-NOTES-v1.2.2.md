# Onigiri Player v1.2.2

## English

### New Features & Improvements
- **Refined UI & Workspace** (`app/index.html`, `app/desktop.css`, `app/player.js`):
  - **Consolidated Display Menu & Command Palette (`Cmd/Ctrl + K`)**: Grouped Control level, Theme, and Language into the Display popover and added a keyboard-first Command Palette to search and trigger tracks, playlists, modes, tuning presets, scenes, and actions.
  - **Music Quick Browse**: Replaced the sparse left card in Music mode with a tabbed **Up next / Albums / Playlists** browser with cover thumbnails.
  - **Resizable Side Panel & Auto-Hiding Video Controls**: Drag the side panel border to resize (260–640 px, double-click to reset, persisted); stage overlay buttons now auto-fade during video playback and double-clicking toggles fullscreen.
- **Library, Playlists & Built-in Metadata** (`app/metadata-parser.cjs`, `app/media-tools.cjs`, `app/main.cjs`, `app/player.js`, `app/studio.js`):
  - **Pure-Node Metadata, Artwork & ReplayGain Parser**: Automatically reads tags, embedded cover art, duration, sample rate/bit depth, and ReplayGain / R128 gain for MP3 (ID3v2/v1), FLAC, MP4/M4A, OGG (Vorbis/Opus), and WAV even when `ffprobe` is not installed.
  - **In-Place Playlist Editor**: Add tracks from the library/queue context menu or action button, reorder via drag-and-drop or `↑`/`↓`, rename playlists, add the current track, or remove individual items directly.
  - **Library Sorting, Filtering & Multi-Select**: Sort by Name, Recently added, Most played, Duration, or Favorites; filter by All / Video / Audio / Favorites / Not in playlist / Missing files; bulk-select via checkboxes or `Shift`/`Cmd`+click.
  - **Watch Folders & Missing-File Relinking**: Register folders in **Settings → General & display** for automatic scanning/watching, and relocate moved files right from the Library list.
- **Audio, Video Learning & Desktop Integration** (`app/audio-engine.js`, `app/main.cjs`, `app/player.js`):
  - **Output Device Picker & Auto-Switching Profiles**: Choose the audio output device in Sound & tuning and optionally auto-apply Speaker/Headphones/Night profiles per device.
  - **ReplayGain / R128 Loudness Normalization & Crossfade**: Transparent ReplayGain support when normalization is enabled, plus 0–12 s audio track crossfading.
  - **Shadowing Mode & 1-Click Line A–B Loop**: Auto-pause at the end of each subtitle line for language study (`CC` menu) and loop any transcript line in one click.
  - **Seekbar Thumbnail Previews, Extended Video Adjustments & A–B Clip Export**: Hover the seekbar to preview video frames, adjust saturation/zoom/aspect ratio, and export A–B segments as MP3/WAV/FLAC/MP4 (via FFmpeg).
  - **Tray Residency & Always-on-Top / Opacity Mini Player**: Keep playing audio/ambience/brainwave tones in the menu bar / system tray when closing the window, and toggle always-on-top pin & opacity in mini mode.

### Downloads and verification
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.2.2-SHA256SUMS.txt` attached to this release.
- Automated tests passed (83 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **UI・ワークスペースの洗練**（`app/index.html`, `app/desktop.css`, `app/player.js`）:
  - **表示メニュー集約＆コマンドパレット（`Cmd/Ctrl + K`）**: 操作レベル・テーマ・言語を「表示」ポップオーバーへまとめ、曲・プレイリスト・モード・調律・シーン・各種操作を即座に検索・実行できるコマンドパレットを追加しました。
  - **音楽モード「クイック選曲」**: 音楽モード左カラムを「再生キュー／アルバム／プレイリスト」のタブ切替ブラウザー（ジャケットサムネイル付き）に刷新しました。
  - **右パネル幅のドラッグ調整＆動画オーバーレイ自動フェード**: 右パネル境界のドラッグで幅調整・記憶（ダブルクリックでリセット）が可能になり、動画再生中は右上ツールを自動フェードアウト＆ダブルクリックで全画面切替に対応しました。
- **ライブラリ・プレイリスト・メタデータ**（`app/metadata-parser.cjs`, `app/media-tools.cjs`, `app/main.cjs`, `app/player.js`, `app/studio.js`）:
  - **`ffprobe` 不要の組み込みメタデータ・ジャケット・ReplayGain 解析**: MP3（ID3v2/v1）・FLAC・MP4/M4A・OGG（Vorbis/Opus）・WAV の曲情報・埋め込みカバーアート・ReplayGain / R128 を外部ツールなしで自動読み込みします。
  - **プレイリスト直接編集**: ライブラリやキューの右クリック／ボタンから既存・新規プレイリストへ追加でき、プレイリスト内でドラッグ／ボタン並び替え・名前変更・再生中曲の追加・1曲削除が可能です。
  - **ライブラリ並び替え・絞り込み・複数選択**: 名前／追加日／再生回数／長さ／お気に入り優先での並び替え、種類・未所属・リンク切れフィルタ、チェックボックスや `Shift`/`Cmd` クリックでの一括操作に対応しました。
  - **監視フォルダ＆リンク切れ再リンク**: 「設定 → 全般・表示」からフォルダ監視を登録して自動追加でき、移動したファイルはライブラリ一覧から再リンクできます。
- **音質・動画学習・デスクトップ統合**（`app/audio-engine.js`, `app/main.cjs`, `app/player.js`）:
  - **出力デバイス選択＆プロファイル自動切替**: 音響・調律パネルから再生デバイスを切り替え、デバイスごとにスピーカー／ヘッドホン／夜間プロファイルを自動適用できます。
  - **ReplayGain / R128 ラウドネス正規化＆クロスフェード**: 音量正規化有効時にトラックの ReplayGain 値を反映し、0〜12秒の曲間クロスフェードに対応しました。
  - **シャドーイングモード＆字幕1文 A–B ループ**: `CC` メニューから1文ごとの自動一時停止を切り替えられ、文字起こし一覧の各行から1クリックで A–B リピートできます。
  - **シークサムネイルプレビュー・映像調整拡張・A–B区間切り出し**: シークバーホバーで動画コマをプレビューし、彩度・拡大・アスペクト比調整や A–B 区間の切り出し保存（MP3/WAV/FLAC/MP4）が行えます。
  - **トレイ常駐＆ミニプレイヤー最前面ピン/透明度調整**: ウインドウを閉じてもトレイ常駐で再生継続でき、ミニプレイヤーで常に最前面の切り替えと透明度調整が可能です。

### 配布物と検証
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.2.2-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（83件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
