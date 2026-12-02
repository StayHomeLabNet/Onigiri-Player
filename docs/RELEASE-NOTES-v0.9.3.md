# Onigiri Player v0.9.3

## English

### What's new

- The Relaxation mixer now offers 174, 285, 396, 417, 432, 528, 639, 741, 777, 852, 888, and 963 Hz sine tones. You can change the tone while it plays and use the selected frequency for meditation bells. The existing A4 = 432 Hz and C5 = 528 Hz track tuning options remain separate from the tone generator.
- The AI & Search panel now explains the workflow on screen: connect a provider when using AI, find tracks and review the draft, then search scenes using subtitles or a transcript. The AI checkboxes have explicit labels, the source selector has a visible label, and scene search appears before timestamped notes.
- YouTube selection now shows whether its Data API key is stored and links directly to the YouTube settings. The settings include official Google setup, API enablement, and credentials links. Key saving displays OS credential-store progress, retains the entered key on failure, and brings the app forward for an OS confirmation prompt. A missing key is reported before an AI selection request is sent.
- App Updates now offers **Reinstall this version**. It looks up the exact version tag on GitHub Releases, verifies the matching platform archive and SHA-256 digest, then uses the existing replacement and restart flow.
- LAN browser pages now send only their origin as the referrer required by YouTube embeds; API and media responses retain the no-referrer policy. The LAN popover follows its header button, the Open split button has one focus outline, and the Settings gear is sized to match nearby controls.
- Fixed same-version reinstall being incorrectly reported as unavailable in portable macOS and Windows builds. The updater now checks the actual release bundle layout. On macOS, an app running through App Translocation shows instructions to move and relaunch it before replacing the bundle. The Open split button no longer draws an inner border on hover.
- The LAN pairing page now fits narrow mobile screens: the header uses two rows and the pairing card stays within the viewport.
- The user manual and all supported UI translations were updated for the new controls.

### Downloads and verification

- Portable ZIPs are provided for macOS Apple Silicon and Intel, and Windows x64 and Arm64. Compare each ZIP with `SHA256SUMS.txt` in this release.
- All 21 automated tests passed, including the tagged-release lookup and portable bundle checks for same-version reinstall. The LAN pairing page was rendered in Japanese and English at a 414 CSS-pixel viewport without horizontal overflow. The macOS bundles passed code-signature and ZIP checks, and both Windows archives passed ZIP checks. The previous macOS Electron smoke test covered playback, audio effects, tone selection, AI controls, LAN browser playback, and settings. The current test environment did not enter macOS fullscreen; the replaced binaries have not yet been exercised on Windows.

### Notes

- These archives replace the earlier v0.9.3 uploads. Use **Reinstall this version** if your installed build offers it; otherwise download the new ZIP manually.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included.
- The reported freeze after saving a YouTube key could not be reproduced in the test environment; the key-saving flow and confirmation prompt visibility were improved, but behavior on the affected Mac remains to be confirmed.
- YouTube playback and the menu positions still need confirmation on the affected iPhone and Mac.

## 日本語

### 主な変更

- リラクゼーションのミキサーで174、285、396、417、432、528、639、741、777、852、888、963 Hzの正弦波トーンを選べるようにしました。再生中も切り替えられ、選択した周波数を瞑想ベルにも使えます。既存のA4＝432 Hz、C5＝528 Hzの曲全体の調律とは別の機能です。
- 「AI・検索」タブに、AI接続、選曲と下書き、字幕・文字起こしからの場面検索の手順を表示しました。AIのチェック項目と選曲元を明確にし、場面検索を時刻付きメモより先に配置しました。
- YouTube選曲でData APIキーの保存状態と設定へのボタンを表示します。設定にはGoogle公式手順、APIの有効化、認証情報画面への導線を追加しました。キー保存中はOSの資格情報ストアの状態を示し、失敗時は入力値を保持します。OSの確認画面が前面に出るようアプリをフォーカスし、キーがない場合はAI選曲リクエストの前に案内します。
- 「バージョン更新」に**同じバージョンを再インストール**する選択肢を追加しました。GitHub Releasesの該当タグから配布物を取得し、OS・CPUに合うZIPとSHA-256を確認してから既存の置き換え・再起動処理を使います。
- LANブラウザのYouTube埋め込みに必要な参照元として、ページのオリジンだけを送るよう修正しました。APIとメディアの応答は参照元を送らない設定を維持します。LANメニューをボタンの近くに配置し、「開く」のフォーカス枠を一つにまとめ、設定の歯車を周囲のボタンに合わせて拡大しました。
- macOS・Windowsのポータブル版で「同じバージョンを再インストール」が利用不可と誤表示される問題を修正しました。実際の配布アプリの配置を確認します。macOSのApp Translocation中は、アプリを移動して再起動する手順を表示します。「開く」の分割ボタンではホバー時の内側ボーダーをなくしました。
- LANのペアリング画面を狭いスマートフォン幅に収めました。ヘッダーを2行にし、カードが画面外にはみ出さないようにしました。
- 新しい操作に合わせてマニュアルと対応言語のUI翻訳を更新しました。

### 配布と検証

- macOSのApple Silicon・Intel用、Windowsのx64・Arm64用ポータブルZIPを提供します。各ZIPはこのリリースの `SHA256SUMS.txt` と照合できます。
- 同じ版の再インストール時に該当タグとポータブル版の配置を確認するテストを含め、自動テスト21件が通過しました。LANのペアリング画面を414 CSSピクセル幅で日本語・英語表示し、横方向にはみ出さないことを確認しました。macOS版の署名とZIP、Windows版のZIPの整合性を確認しました。以前のmacOS上のElectron画面試験では再生、音声効果、トーン選択、AI操作、LANブラウザ再生、設定を確認しています。今回の試験環境ではmacOSの全画面に移行できず、差し替えたWindows版の実機動作も未検証です。

### 補足

- これらのZIPは以前のv0.9.3配布物を差し替えます。インストール済みのアプリに「同じバージョンを再インストール」があれば利用できます。ない場合は新しいZIPを手動で取得してください。
- macOS版はアドホック署名です。Developer ID公証とWindows Authenticode署名は含まれません。
- YouTubeキー保存後に操作不能になる現象は試験環境で再現できていません。保存中の表示と確認画面への導線を改善しましたが、影響を受けたMacでの解消確認は未了です。
- YouTube再生とメニュー位置は、影響を受けたiPhoneとMacでの確認がまだ必要です。
