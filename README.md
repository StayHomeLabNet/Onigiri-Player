# Onigiri Player

Onigiri Playerは、動画と音楽の再生、字幕・文字起こしを使った場面検索・翻訳、リラクゼーション・瞑想、LAN内のブラウザ再生・ホスト操作をまとめたデスクトップアプリです。日本語、英語、中国語（簡体字・繁体字）、韓国語、スペイン語、フランス語、ドイツ語の8言語UIを備えています。

[最新版のダウンロード](https://github.com/StayHomeLabNet/Onigiri-Player/releases/latest) · [ユーザーマニュアル（日本語）](docs/MANUAL.ja.md) · [English Manual](docs/MANUAL.en.md) · [リリースノート (v1.0.0)](docs/RELEASE-NOTES-v1.0.0.md)

各言語マニュアル: [日本語](docs/MANUAL.ja.md) · [English](docs/MANUAL.en.md) · [简体中文](docs/MANUAL.zh-CN.md) · [繁體中文](docs/MANUAL.zh-TW.md) · [한국어](docs/MANUAL.ko.md) · [Español](docs/MANUAL.es.md) · [Français](docs/MANUAL.fr.md) · [Deutsch](docs/MANUAL.de.md)

v1.0.0 では、動画・音楽・リラクゼーション・瞑想・学習/AI・LANリモコンのすべてを正式版として統合し、2ペイン構成の設定画面・リリースノート付きのアプリ内アップデート画面・デュアル字幕・AI字幕翻訳・AI要約/目次生成・映像補正・ビジュアライザー・スマートスピード・お気に入り・一括JSONバックアップ・`.m3u8` 連携・多言語オンラインマニュアルを実装しました。

## 対応する配布物

| OS | CPU | 配布形式・起動方法 |
| --- | --- | --- |
| macOS | Apple Silicon（arm64） / Intel（x64） | `.dmg` を開いて `Onigiri Player.app` を Applications へドラッグ、または `.zip` を展開 |
| Windows | x64 / Arm64 | `-Setup.exe` インストーラーで導入、または `.zip` を展開して `Onigiri Player.exe` を開く |
| Linux | x64 / Arm64 | `.tar.gz` を展開し、`./onigiri-player` を実行 |

Windowsでは実行ファイルと同じフォルダに展開されたランタイムも必要です。macOS版はアドホック署名です。Developer ID署名・公証とWindows Authenticode署名は今回の配布には含まれません。公開した配布物は同じリリースの `SHA256SUMS.txt` と照合できます。

## 主な機能

- **動画・音楽再生**：4つのモード（動画・音楽・リラクゼーション・瞑想）を切り替え可能。ピクトインピクチャー（`P`）、スクリーンショット保存（`S`）、左右反転・90°回転・明るさ/コントラスト調整、コマ送り/戻し（`,` / `.`）、ビジュアライザー、無音区間の自動早送り（スマートスピード）、OS メディアキー連携に対応しています。
- **音響・調律・DSP**：10バンドグラフィックEQ、ハイ/ローカット、コンプレッサー、リバーブ、ステレオ幅、エキサイター、クロスフィード、出力プロファイル（スピーカー / ヘッドホン / 夜間・小音量）、調律（432Hz / 528Hz）、1×ギャップレス再生、曲ごとのA–Bリピート・速度記憶を備えています。
- **字幕・文字起こし・AI・メモ**：同フォルダ内の同名字幕（`.srt` / `.vtt` / `.lrc`）自動読み込み、デュアル字幕（2言語同時表示）とサイズ変更、ローカル文字起こし、AIによる場面検索・字幕翻訳・要約＆目次生成、ワンキーしおり（`B`）＆時刻付きメモの編集・Markdown書き出し・Onigiri Notes用コピーが可能です。
- **リラクゼーション・瞑想**：雨音・焚き火・風・波音・ブラウンノイズのリアルタイム合成、12種類のソルフェジオ等のトーン周波数、呼吸ガイド（4-4 / ボックス 4-4-4-4 / 4-7-8）と完了セッション記録、スリープタイマーを搭載しています。
- **ブラウザ・LAN共有＆スマホリモコン**：QRコードと6桁コードでスマホ等から接続し、この端末での再生（Media Session / 検索 / シャッフル / リピート対応）と、ホスト側の再生・キュー選曲・サウンド調整・スリープタイマー操作が行えます。
- **プレイリスト・管理・アップデート**：`.m3u8` エクスポート/インポート、お気に入り＆スマートリスト、一括JSONバックアップ/復元、2ペイン設定画面、ヘルプメニューからのオンラインマニュアル表示・リリースノート確認・アプリ内アップデート＆同一バージョン再インストールに対応しています。

FFmpeg、ffprobe、whisper.cpp、Whisperモデル、AIのCLIやOllamaモデルは任意の外部ツールです。必要な機能だけ設定できます。

## ソースからの起動とビルド

Electron 45.5.0で `app/` を起動できます。macOSでは次のコマンドでMac・Windows向けの配布ZIPを作成します。初回はElectronの公式配布物を取得し、公式SHA-256値と照合します。

```sh
./scripts/build-mac-windows.sh
node --test scripts/test-*.cjs
```

実変換を含めるには、テスト時に `ONIGIRI_TEST_FFMPEG` と `ONIGIRI_TEST_FFPROBE` に各実行ファイルのパスを指定します。LANテストは非ループバックのIPv4インターフェースを一時的に使います。

ElectronとChromiumのライセンス文書は配布物に同梱されています。QRコード生成には Kazuhiko Arase のMITライセンスの実装を使用しています。ライセンスは [同梱文書](app/vendor/QR-LICENSE.txt) を参照してください。
