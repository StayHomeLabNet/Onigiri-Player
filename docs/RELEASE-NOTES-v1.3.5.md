# Onigiri Player v1.3.5

## English

### New Features & Improvements
- **Media Thumbnails, View Modes, Sizes, Density & Sorting** (`app/index.html`, `app/desktop.css`, `app/player.js`, `app/server.cjs`, `app/browser.html`, `app/browser.js`, `app/style.css`):
  - Automatically generate and cache video frame thumbnails and embedded audio cover art across Library, Queue, History, and the LAN browser library (`GET /artwork/:id`).
  - Added per-section **View mode** (`List` / square `1:1` `Grid` cards with overlaid gradient title & metadata / `Compact`), **Size** (`Small` / `Medium` / `Large`), **Info density** (`Detailed` with duration, artist, album, format, play count, and source badge / `Simple` with title & duration), and expanded **Sort** + **Ascending/Descending (`↑` / `↓`)** controls.
- **SMB Share Browsing & Clickable Breadcrumbs** (`app/smb.cjs`, `app/main.cjs`, `app/server.cjs`, `app/player.js`, `app/browser.html`, `app/browser.js`, `app/desktop.css`, `app/style.css`):
  - Browse folders inside connected SMB shares (`smbBrowse` / `POST /smb/browse`), navigate up or via clickable path breadcrumbs, play individual files immediately, or add selected items / entire folders (with optional watch-folder registration).
  - Made path breadcrumbs clickable in both DLNA/UPnP and SMB browsers on Desktop and LAN browser UIs.
- **Auto Mode & Mode Visibility Controls** (`app/index.html`, `app/desktop.css`, `app/studio.js`, `app/player.js`, `app/main.cjs`, `app/server.cjs`, `app/browser.js`):
  - Added **Video** and **Music** to **Settings → General & display → Mode visibility** (arranged horizontally with a one-click **Auto mode** button) and **Settings → LAN sharing → Modes available in LAN & browser**.
  - When all five modes are hidden in Desktop settings, **Auto mode** activates: the Media view fills the screen on launch/idle with `Library`, `Up next`, `Playlists`, and `History` across the top, top-bar **Media**, **AI and search**, and **Sound and tuning** buttons replace the side tab bar, and playback automatically switches to the Video or Music screen based on the active media.
  - Added configurable default library view settings for Auto mode (defaulting to `Tracks`, `Name`, `↑`, `All`, `Grid`, `Medium`, `Detailed info`).
- **Settings Reorganization & Search** (`app/studio.js`, `app/desktop.css`, `app/player.js`):
  - Split **📡 LAN sharing** into its own settings tab with quick cross-links to/from the LAN sharing dialog, flattened nested General cards, and added a **Search settings…** filter in the settings sidebar.
  - Aligned the `Open files` dropdown chevron with `Settings presets`.

### Downloads and verification
- Official landing page: https://player.stayhomelab.net/
- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.3.5-SHA256SUMS.txt` attached to this release.
- Automated tests passed (119 passed, 6 environment-dependent FFmpeg/Windows tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

---

## 日本語

### 新機能・改善点
- **メディアサムネイル・表示方法／サイズ／詳細簡易表示・並び替え拡充**（`app/index.html`, `app/desktop.css`, `app/player.js`, `app/server.cjs`, `app/browser.html`, `app/browser.js`, `app/style.css`）:
  - 動画の代表フレーム自動キャプチャおよび音楽の埋め込みカバーアート取得・キャッシュに対応し、ライブラリ・再生キュー・履歴および LAN 共有ブラウザ版（`GET /artwork/:id`）にサムネイルを表示できるようにしました。
  - **表示方法**（`リスト`／正方形 `1:1` サムネイル上にタイトルと情報を重ねる `グリッド`／`コンパクト`）、**表示サイズ**（`小`・`中`・`大`）、**表示情報**（再生時間・アーティスト・アルバム・形式・再生回数・ソースバッジを表示する `詳細表示`／タイトルと長さのみの `簡易表示`）、および **形式順・昇順/降順（`↑` / `↓`）** を追加しました。
- **SMB 共有フォルダ接続後ブラウズ ＆ パンくずクリック移動**（`app/smb.cjs`, `app/main.cjs`, `app/server.cjs`, `app/player.js`, `app/browser.html`, `app/browser.js`, `app/desktop.css`, `app/style.css`）:
  - SMB 共有へ接続後、共有先のフォルダ階層をブラウズ（`smbBrowse` / `POST /smb/browse`）して移動・即時再生・個別選択またはフォルダ一括登録できるようにしました。
  - デスクトップ版・LAN 共有ブラウザ版の DLNA/UPnP・SMB ブラウザー上部のパス表示をクリック可能なパンくずリストにし、途中階層へワンクリックで戻れるようにしました。
- **自動モード ＆ モード表示設定の拡充**（`app/index.html`, `app/desktop.css`, `app/studio.js`, `app/player.js`, `app/main.cjs`, `app/server.cjs`, `app/browser.js`）:
  - 設定 → 全般・表示の **「モードの表示」**（横並び配置＋ワンクリックで全解除する **「自動モード」** ボタン付き）および設定 → LAN共有の **「LAN・ブラウザで使うモード」** に **「動画」「音楽」** を追加しました。
  - デスクトップ版で全5モードを非表示にすると **自動モード** が有効になり、未再生時は「ライブラリ・再生キュー・プレイリスト・履歴」が最上部に並ぶ全画面メディア表示、上部バーに **「メディア」「AI・検索」「音響・調律」** ボタンを配置し、再生時はメディア種別に応じて動画画面／音楽画面へ自動で切り替わります。
  - 自動モード時のライブラリ初期表示（初期値：`曲`・`名前順`・`↑`・`すべて`・`グリッド`・`中`・`詳細表示`）を設定から登録できるようにしました。
- **設定画面の「LAN共有」独立・構成整理・設定検索**（`app/studio.js`, `app/desktop.css`, `app/player.js`）:
  - 設定画面から **「📡 LAN共有」** を独立タブとして分離し、LAN共有ダイアログとの相互ジャンプボタンを追加、全般タブの二重カードを解消し、設定ナビ上部に **「設定を検索…」** フィルターを追加しました。
  - 「開く」ボタン右側の矢印を「設定プリセット」と同等の SVG シェブロンに揃えました。

### 配布物と検証
- 公式サイト（ランディングページ）: https://player.stayhomelab.net/
- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.3.5-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（119件成功、FFmpeg・Windows環境依存テスト6件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。
