# Onigiri Player

Onigiri Playerは、動画と音楽の再生、字幕・文字起こしを使った場面検索、LAN内のブラウザ再生をまとめたデスクトップアプリです。日本語、英語、中国語（簡体字・繁体字）、韓国語、スペイン語、フランス語、ドイツ語のUIを備えています。

[最新版のダウンロード](https://github.com/StayHomeLabNet/Onigiri-Player/releases/latest) · [ユーザーマニュアル](docs/MANUAL.md) · [リリースノート](docs/RELEASE-NOTES-v0.9.3.md)

v0.9.3ではリラクゼーションのトーンを12種類の周波数から選べるようにし、AI・検索タブとYouTube APIキー設定の案内、LANブラウザのYouTube再生とヘッダー操作の表示を改善しました。同じバージョンをGitHubから再インストールする機能も追加しています。配布物の検証状況はリリースノートを参照してください。

## 対応する配布物

| OS | CPU | 起動方法 |
| --- | --- | --- |
| macOS | Apple Silicon（arm64） / Intel（x64） | ZIPを展開し、`Onigiri Player.app` を開く |
| Windows | x64 / Arm64 | ZIPを展開し、フォルダ内の `Onigiri Player.exe` を開く |

Windowsでは実行ファイルと同じフォルダに展開されたランタイムも必要です。macOS版はアドホック署名です。Developer ID署名・公証とWindows Authenticode署名は今回の配布には含まれません。公開した配布物は同じリリースの `SHA256SUMS.txt` と照合できます。

## できること

- 動画、音楽、リラクゼーション、瞑想を再生中に切り替えられます。下部の再生バーと右パネルから、キュー、プレイリスト、字幕・歌詞、チャプター、再生速度、A–Bリピート、調律、10バンドEQや音声エフェクトを操作できます。
- 選曲と場面検索ではOllama、Codex CLI、Claude Code CLI、Google Antigravity CLI、OpenAI API、Claude API、Gemini APIを選べます。YouTubeの曲検索には別途YouTube Data APIを設定します。下書きに曲を固定して並べ替え、保存できます。Google Desktop OAuthを設定するとYouTubeに非公開プレイリストを作成できます。
- 字幕と文字起こしから場面を探し、該当時刻に移動できます。字幕の編集、テキスト・LRC出力、時刻付きメモのMarkdown出力に対応します。
- ホストで共有する項目を選び、同じPCまたはLAN上のブラウザで再生できます。同じPCではアプリからブラウザを開き、LANでは6桁のコードで接続します。ホスト操作権限は端末ごとに付与します。
- 配布版の「設定」→「バージョン更新」から、GitHub Releasesの新しい安定版を確認し、同じ版を再インストールできます。適用時にアーキテクチャとSHA-256を照合して再起動します。

FFmpeg、ffprobe、whisper.cpp、Whisperモデル、AIのCLIやOllamaモデルは任意の外部ツールです。必要な機能だけ設定できます。検証状況と制約はマニュアルとリリースノートを参照してください。

## ソースからの起動とビルド

Electron 45.5.0で `app/` を起動できます。macOSでは次のコマンドでMac・Windows向けの配布ZIPを作成します。初回はElectronの公式配布物を取得し、公式SHA-256値と照合します。

```sh
./scripts/build-mac-windows.sh
node --test scripts/test-*.cjs
```

実変換を含めるには、テスト時に `ONIGIRI_TEST_FFMPEG` と `ONIGIRI_TEST_FFPROBE` に各実行ファイルのパスを指定します。LANテストは非ループバックのIPv4インターフェースを一時的に使います。

ElectronとChromiumのライセンス文書は配布物に同梱されています。QRコード生成には Kazuhiko Arase のMITライセンスの実装を使用しています。ライセンスは [同梱文書](app/vendor/QR-LICENSE.txt) を参照してください。
