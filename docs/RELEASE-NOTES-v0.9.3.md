# Onigiri Player v0.9.3

## English

### What's new

- The Relaxation mixer now offers 174, 285, 396, 417, 432, 528, 639, 741, 777, 852, 888, and 963 Hz sine tones. You can change the tone while it plays and use the selected frequency for meditation bells. The existing A4 = 432 Hz and C5 = 528 Hz track tuning options remain separate from the tone generator.
- The AI & Search panel now explains the workflow on screen: connect a provider when using AI, find tracks and review the draft, then search scenes using subtitles or a transcript. The AI checkboxes have explicit labels, the source selector has a visible label, and scene search appears before timestamped notes.
- The user manual and all supported UI translations were updated for the new controls.

### Downloads and verification

- Portable ZIPs are provided for macOS Apple Silicon and Intel, and Windows x64 and Arm64. Compare each ZIP with `SHA256SUMS.txt` in this release.
- All 19 automated tests passed. The macOS Electron smoke test covers playback, audio effects, tone selection, AI controls, LAN browser playback, and settings. macOS bundles passed code-signature and ZIP integrity checks, and Windows archives passed ZIP integrity checks. The current test environment did not enter macOS fullscreen, so fullscreen in the packaged app and Windows runtime behavior remain unverified.

### Notes

- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.

## 日本語

### 主な変更

- リラクゼーションのミキサーで174、285、396、417、432、528、639、741、777、852、888、963 Hzの正弦波トーンを選べるようにしました。再生中も切り替えられ、選択した周波数を瞑想ベルにも使えます。既存のA4＝432 Hz、C5＝528 Hzの曲全体の調律とは別の機能です。
- 「AI・検索」タブに、AI接続、選曲と下書き、字幕・文字起こしからの場面検索の手順を表示しました。AIのチェック項目と選曲元を明確にし、場面検索を時刻付きメモより先に配置しました。
- 新しい操作に合わせてマニュアルと対応言語のUI翻訳を更新しました。

### 配布と検証

- macOSのApple Silicon・Intel用、Windowsのx64・Arm64用ポータブルZIPを提供します。各ZIPはこのリリースの `SHA256SUMS.txt` と照合できます。
- 自動テスト19件が通過しました。macOS上のElectron画面試験で再生、音声効果、トーン選択、AI操作、LANブラウザ再生、設定を確認しました。macOS版の署名とZIP、Windows版のZIPの整合性を確認しました。今回の試験環境ではmacOSの全画面に移行できず、配布版の全画面とWindows実機での動作は未検証です。

### 補足

- macOS版はアドホック署名です。Developer ID公証とWindows Authenticode署名は含まれません。
