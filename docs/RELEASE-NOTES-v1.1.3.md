# Onigiri Player v1.1.3

## English

### `A4 = 432 Hz` / `C5 = 528 Hz` tuning bug fixes & audio quality improvements

- Fixed pitch wobble, tempo instability, and noise bugs during `A4 = 432 Hz` and `C5 = 528 Hz` tuned playback:
  - Added a **Tuning mode** selector (`Pure resampling (Best quality)` vs. `Preserve tempo (High precision)`), defaulting to **Pure resampling** (`preservesPitch = false` varispeed) for zero phase distortion, zero tempo jitter, and zero splice noise.
  - Integrated the **Signalsmith Stretch** (MIT License) WebAssembly engine (`app/vendor/signalsmith-stretch.wasm`) for the **Preserve tempo (High precision)** mode, replacing the artifact-prone JS phase vocoder / WSOLA splices.
  - Upgraded the JS fallback resampler to a 16-tap Blackman-Harris windowed-sinc interpolator and fixed lookahead buffering so `432 Hz` playback never stalls or introduces aliasing hiss.
- Improved normal (untuned) playback quality with **automatic true bypass** and a refined master limiter:
  - When EQ, filters, effects, normalization, tuning, and audio offset are all inactive, audio automatically bypasses the `AudioWorklet`, 10-band EQ, stereo matrix, delay, and compressor.
  - Changed the master safety limiter to a transparent hard-knee configuration (`-0.2 dB`, `knee: 0`, `ratio: 20`) and engaged it only when active processing or ambience mixing can push peaks above 0 dBFS.

### Downloads and verification

- macOS: arm64 / x64, DMG and ZIP. Windows: x64 / arm64, Setup EXE and ZIP. Linux: x64 / arm64, tar.gz.
- Verify packages using `Onigiri-Player-1.1.3-SHA256SUMS.txt` attached to this release.
- Automated tests passed (72 passed, 4 environment-dependent PowerShell tests skipped, 0 failed). Windows and Linux native execution has not been verified on those operating systems.
- macOS builds use ad hoc signing. Developer ID notarization and Windows Authenticode signing are not included. Optional voice engines and models are installed separately.

## 日本語

### `A4 = 432 Hz` / `C5 = 528 Hz` 調律再生時のバグ修正と音質改善

- `A4 = 432 Hz` / `C5 = 528 Hz` 調律再生時に発生していたピッチの揺らぎ・テンポの不安定さ・ノイズのバグを修正しました：
  - **「調律方式」**（`高音質（純粋リサンプリング）`／`テンポ維持（高精度エンジン）`）を追加し、デフォルトを位相崩れ・揺らぎ・ノイズのない **高音質（純粋リサンプリング）** に変更しました。
  - テンポを維持したい用途向けに、MITライセンスの **Signalsmith Stretch** WebAssembly エンジン（`app/vendor/signalsmith-stretch.wasm`）を組み込みました。
  - JS フォールバック側も 16タップ Blackman-Harris 窓付き Sinc 補間と先読み制御に刷新し、エイリアシングノイズや途切れを解消しました。
- 通常再生（調律オフ時）の音質も改善しました：
  - EQ・エフェクト・調律・音量正規化・音声オフセットがすべて無効な通常再生時は、手動でピュアダイレクトをオンにしなくても `AudioWorklet`・10段EQ・ミキサー/ディレイ・コンプレッサーを**自動トゥルーバイパス**するようにしました。
  - マスターリミッターもエフェクト・環境音使用時のみ作動する透明なハードニー設定（`-0.2 dB`、`knee: 0`、`ratio: 20`）に見直しました。

### 配布物と検証

- macOS（arm64 / x64：DMG・ZIP）、Windows（x64 / arm64：Setup EXE・ZIP）、Linux（x64 / arm64：tar.gz）を添付しています。
- 添付の `Onigiri-Player-1.1.3-SHA256SUMS.txt` で配布物を検証できます。
- 自動テスト（72件成功、PowerShell環境依存テスト4件スキップ、失敗なし）を通過しています。Windows / Linux 実機での動作確認は未実施です。
- macOS版はアドホック署名であり、Developer ID 公証や Windows Authenticode 署名は含まれません。音声合成エンジン・モデルは別途導入が必要です。
