# Onigiri Player v1.1.1

## English

### LAN connection management

- Added device connection expiry (default: 2 hours) and pairing code expiry (default: 10 minutes). Configure defaults in Settings → General & display → LAN sharing.
- Reissue a pairing code from the LAN screen. The old code stops working immediately; already paired devices stay connected until their own expiry or revocation.
- Set or renew each device's expiry, revoke a device, and choose the media available to each device. Choose all globally shared items or a specific selection, including an empty selection.
- Device scopes apply to library listings, media, subtitles, and restricted host controls. Tightening a scope or expiring a session closes affected streams. Browser libraries refresh automatically. Data already downloaded or buffered cannot be recalled.
- Added HTTP / HTTPS selection in Settings. HTTP is the default and works without certificate setup. HTTPS encrypts traffic and includes certificate fingerprints and certificate export for first-time trust setup. Changing the protocol restarts sharing and requires devices to reconnect using the new URL and code.

### Playback and reliability fixes

- Same-version rebuild: replaced the LAN video's native controls with app controls. The bottom-right Playback Speed menu offers up to 3×, including 2.5×, and retains the selection when switching videos. Playback, seeking, subtitles, chapters, mute, and supported picture-in-picture remain available. Devices without element fullscreen use in-page expansion so the custom speed menu remains accessible. OS controls outside the page are not modified.
- LAN browser playback keeps the selected speed when switching videos. Changes made through the browser's native video controls also synchronize with the app. Added clearer speed labels and a 2.5× option alongside 3×.
- Smart speed no longer slows 2.5× or 3× playback during silent sections.
- Windows in-app updates preserve the previous installation and user-added files in `.onigiri-update-…/previous` beside the app folder. Setup installations receive updated version registration and a manifest-based uninstaller that removes shipped files without deleting user additions. Failed replacement/start operations restore the previous installation.
- Qwen voice generation now times out and releases waiting requests when its process exits or the input pipe fails.
- M3U export includes full local paths. Import prefers exact paths and skips ambiguous same-name files instead of selecting media from the wrong folder.

### Downloads and verification

- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.1.1-SHA256SUMS.txt` attached to this release.
- Automated tests, real FFmpeg conversion, PowerShell update/rollback/uninstall filesystem checks, and Electron settings / HTTPS playback / LAN management checks passed. Registry and shortcut operations were mocked in PowerShell tests; Windows and Linux native execution has not been verified on those operating systems.
- If an older Windows Setup installation cannot apply the update, download a package from this release and use a separate empty folder. Do not overwrite or uninstall an old folder containing personal files without backing them up first.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included. Optional voice engines and models are installed separately.

## 日本語

### LAN接続管理

- 端末の接続期限（初期値2時間）とペアリングコードの有効期限（初期値10分）を追加しました。設定 → 全般・表示 → LAN共有で初期値を変更できます。
- LAN画面からペアリングコードを再発行できます。旧コードは直ちに無効になりますが、接続済みの端末は各端末の期限切れ・解除まで接続を維持します。
- 端末ごとの期限の再設定、接続解除、共有範囲の指定に対応しました。「共有中のすべての項目」または個別選択を指定でき、選択なしにもできます。
- 端末別の共有範囲をライブラリ一覧・動画／音楽・字幕・制限対象のホスト操作に適用します。範囲を狭めた場合や期限切れでは対象ストリームを停止し、ブラウザーの一覧も自動更新します。すでにダウンロード・バッファーされたデータは回収できません。
- 設定画面でHTTP／HTTPSを選択できます。初期値はHTTPで、証明書なしで接続できます。HTTPSでは通信を暗号化し、初回の信頼設定に使う証明書の指紋表示・保存に対応します。通信方式を変更すると共有を再開するため、新しいURLとコードで端末を再接続してください。

### 再生・安定性の修正

- 同一バージョンでの再ビルド：LAN動画内の標準操作をアプリ独自の操作UIに置き換えました。右下の「再生速度」から2.5倍速・3倍速まで選択でき、次の動画にも引き継ぎます。再生・シーク・字幕・チャプター・ミュート・対応端末のピクチャーインピクチャーも利用できます。全画面API非対応の端末ではページ内拡大に切り替え、速度メニューを維持します。ページ外のOS標準操作は変更しません。
- LANブラウザーで次の動画へ移っても再生速度を維持します。ブラウザー標準の動画操作から変更した速度もアプリに同期します。速度表示を明確にし、3倍速に加えて2.5倍速の選択肢を追加しました。
- スマート速度で、2.5倍速・3倍速が無音区間で遅くなる問題を修正しました。
- Windowsのアプリ内更新では、旧インストールと利用者の追加ファイルを、アプリの親フォルダ内の `.onigiri-update-…/previous` に保持します。Setup版では登録バージョンと、配布ファイルだけを削除する新しいアンインストール処理を更新します。置換・起動処理に失敗した場合は旧版に復元します。
- Qwen音声生成にタイムアウトを設け、プロセス終了や入力パイプのエラーでも待機を解除するようにしました。
- M3Uにはローカルファイルのフルパスを書き出します。読み込みでは完全一致を優先し、同名で特定できないファイルは別フォルダのメディアを誤選択せずスキップします。

### 配布物・検証

- macOS：arm64／x64のDMG・ZIP。Windows：x64／arm64のSetup EXE・ZIP。Linux：x64／arm64のtar.gz。
- 添付の `Onigiri-Player-1.1.1-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト、実FFmpeg変換、PowerShellによる更新・復元・アンインストールのファイル操作試験、Electronによる設定・HTTPS動画再生・LAN管理の試験が成功しました。PowerShell試験のレジストリ・ショートカット処理は模擬処理で、Windows／Linux上での実行は未検証です。
- 旧Windows Setup版でアプリ内更新ができない場合は、このリリースから配布物を取得し、別の空フォルダへ導入してください。個人ファイルを含む旧フォルダは、バックアップ前に上書き・アンインストールしないでください。
- macOS版はアドホック署名です。Developer ID公証・Windows Authenticode署名は含みません。追加の音声エンジン・モデルは別途導入します。
