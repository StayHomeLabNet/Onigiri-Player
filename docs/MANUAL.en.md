# Onigiri Player User Manual (English)

[日本語](MANUAL.ja.md) · [简体中文](MANUAL.zh-CN.md) · [繁體中文](MANUAL.zh-TW.md) · [한국어](MANUAL.ko.md) · [Español](MANUAL.es.md) · [Français](MANUAL.fr.md) · [Deutsch](MANUAL.de.md)

## 1. Playback Modes

### Media tools, AI, and YouTube setup

Settings → Media tools shows each tool's purpose, check result, and file location. Discovery checks PATH, macOS Homebrew, and known locations in the home and Downloads folders. Choose files manually if needed, then select OK to save. Arbitrary installation folders may not be discovered.

“Launch verified” means the executable's help or version command succeeded. “File found” means the model file exists; neither is a complete transcription test.

For AI, choose a connection method, provider, model, and authentication. “Connect and use” saves an entered API key and sends a short test. A successful test shows green “Connection verified”; failures show a reason and an HTTP status when available. HTTP 401/403 indicate authentication or permission issues, 402/429 billing or quota issues, and 400/404 model or request issues. Provider quotas and charges apply to tests.

For a standard Google Cloud project, install Google Cloud CLI and run `gcloud auth application-default login` in a terminal. Enable the Vertex AI API and billing and ensure the project has access to the model. In Settings → AI connection, select Google Cloud (ADC), choose Gemini or Claude, enter your project ID and a supported location, then test the connection. The app obtains short-lived access tokens through the CLI. Restart the app after installing the CLI if it is not found. Express mode uses a separate API key.

YouTube search uses a YouTube Data API key. “Saved” confirms storage only. Google connection and OAuth client settings are optional for creating private playlists.

Playing a YouTube URL directly needs none of these settings. Searching YouTube inside the app needs only the API key. To create a private playlist in your YouTube account, import a Google Cloud Desktop app OAuth client JSON file and then connect your Google account. If you search inside the app and then create a playlist, both the search API key and the two connection steps are needed.

Switch playback modes from the top bar, and adjust Control level, Theme, and Language from the **Display** menu. Press `Cmd / Ctrl + K` (or click Quick search) to open the **Command Palette** and jump to any track, playlist, mode, tuning preset, or action. Drag the left border of the side panel to resize it (double-click to reset).
- **Video**: Local/URL/YouTube playback, dual subtitles (with Shadowing mode and 1-click line A–B loop), Picture-in-Picture (`P`), PNG screenshot (`S`), video adjustments (mirror, 90° rotate, brightness, contrast, saturation, zoom, aspect ratio), seekbar thumbnail previews, auto-hiding stage controls, **10s seek back / forward buttons** in Advanced mode, and A–B clip export (MP3/WAV/FLAC/MP4).
- **Music**: Quick browse (Up next / Albums / Playlists), cover art, synced lyrics, 8 real-time audio visualizer modes (click to expand fullscreen with auto-hiding HUD), 1× gapless playback, crossfade (0–12 s), ReplayGain/R128 loudness normalization, audio output device selection with auto-switching profiles, and brainwave tuning/play sync.
- **Library & Desktop**: Video/audio thumbnails, view modes (List / square Grid / Compact), sizes (Small / Medium / Large), info density (Detailed / Simple), sort by name/added/plays/duration/favorites/format with ascending/descending toggle, filter by type/unlisted/missing, multi-select bulk actions, **Add all to queue** from the Library tab right-click menu, in-place playlist editing, built-in `ffprobe`-free tag/cover parsing, **DLNA / UPnP server browsing (with clickable breadcrumbs) & 1-click playback**, **SMB share browsing & playback (`smb://` / `\\host\share`)**, **Auto mode** in Settings → General & display (hide all modes for full-screen Media view and automatic Video/Music switching, with configurable default library view), **watch folders & missing-file relinking**, **tray residency**, and mini-player **always-on-top & opacity** controls.
- **Relaxation**: Mix music with 10 synthesized ambient sounds and 12 tone frequencies. Includes FX-bypassed Brainwave & Binaural Beats (Pure, Binaural, Monaural, Pulse, `-1 Oct`, Sine/Warm tone, Soft/Sharp pulse), Session Ramping (built-in & custom presets, seekable timeline, live volume/mute/sleep sync), custom scene save/delete, audio visualizer, and a fade-out sleep timer.
- **Meditation**: 8 breathing patterns plus Custom breathing (smooth circle animation and countdown synced to exact inhale / hold-in / exhale / hold-out durations), opening/stillness/closing phase controls, optional ramping sync, interval bells, audio visualizer, and completed session history.
- **Panic Hide, Shortcuts & System Info**: In **Settings → Shortcuts & panic**, assign in-app panic keys and **Global panic keys** (modifier+key or F1–F24, active even when the app is not focused), as well as custom one-key shortcuts for 42 actions. View CPU, GPU, memory, and storage status in Settings → System info.
- **Voice Guidance (TTS)**: In Settings → Voice guidance, choose built-in OS speech, local HTTP APIs (**VOICEVOX** `127.0.0.1:50021`, **AivisSpeech** `127.0.0.1:10101`, **COEIROINK v2** `127.0.0.1:50032`), local neural engines (**Kokoro**, **Piper**, **Qwen3-TTS**), or cloud engines (Google Cloud / OpenAI).

## 2. Keyboard Shortcuts (`?` to view)
| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `Cmd / Ctrl + K` | Open command palette |
| `←` / `→` | Seek -5s / +5s |
| `↑` / `↓` | Volume up / down |
| `M` | Toggle mute |
| `F` | Toggle fullscreen |
| `[` / `]` | Speed `-0.1×` / `+0.1×` |
| `,` / `.` | Step frame back / forward (when paused) |
| `R` | Replay previous subtitle line slowly |
| `B` | Add quick bookmark |
| `P` | Toggle Picture-in-Picture |
| `S` | Save video screenshot (PNG) |
| `?` | Show shortcuts dialog |

You can also assign custom one-key shortcuts to 42 actions (including Repeat, Shuffle, `1× ⇄ last speed` toggle, 432 Hz / 528 Hz tuning, output profiles, audio effects, ambience, brainwaves, and mode switching) in **Settings → Shortcuts & panic**. Custom bindings take priority over built-in shortcuts.

## 3. Sound, Tuning & Output Profiles
- **Organized 3 Sub-Tabs & 3-State Side Panel**: Switch between **EQ & Curve**, **Spatial & FX** (organized into 4 collapsible groups with inline toggles), and **Meters, IR & Mastering** with live active-feature count badges and double-click per-slider reset. Cycle the side panel button through **Open → Full-Width 2-Column Studio Console → Hidden**.
- **Signal Path, Precision Meters & Analyzers**: Live reorderable Signal Path chain (drag-and-drop or `◀▶`) with **Bit-Transparent / Pure Direct** badge, ITU-R BS.1770-4 **LUFS-M / LUFS-I**, **True Peak**, **DR/Crest**, **L/R Phase Correlation**, and **Goniometer**, plus **Hi-Res Spectrogram**, **Clipping & DR History**, **A4 Pitch Timeline** (with 1-click apply), and an **Audio Diagnostic Signal Generator**.
- **10-band GEQ & 16-band Parametric EQ (PEQ)**: Interactive curve with Pre/Post FFT overlay, Stereo / Mid / Side / L / R independent bands, **Dynamic PEQ (Threshold/Range)**, **Linear Phase FIR** mode, **AutoEQ (`.txt`) import**, **98 built-in AutoEQ headphone presets**, **L/R Personal Hearing Calibration**, and **Room EQ Microphone Sweep Wizard**.
- **Tuning, Upsampling & Digital Filters**: Historical & Solfeggio presets, **0.1 Hz free tuning & Semitone transpose**, **Varispeed pure resampling** (also in LAN sharing), **Auto A4 Pitch Detector**, **64-tap Kaiser Ultra Sinc**, **Formant Preservation**, **Integer Upsampling (2×/4×)**, **Digital Filter selection (Linear Sharp/Slow, Minimum Phase, Apodizing)**, and **Harmonic Resonator**.
- **Spatial, IR, Dynamics & Mastering**: **Custom IR loader & 5 Built-in Studio IRs**, **Crossfeed models (Standard / BS2B / Jan Meier / Chu Moy)**, **Precision Binaural Room** (head circumference, speaker distance, absorption), **0.01 ms L/R Time Alignment**, **4-Band Stereo Imager**, **Bass Mono Maker**, **3-Band Multiband Dynamics**, **Transient Shaper**, **Dynamic Resonance Suppressor**, **Target LUFS Auto-Leveler (-14 to -23 LUFS)**, **Lookahead True-Peak Limiter**, **TPDF / Psychoacoustic Noise-Shaped Dither (16/20/24-bit)**, and **Parallel Dry/Wet Mix**.
- **Comparison, Memory & Gear Profiles**: **Gain-Matched A/B Compare**, **Blind ABX Test**, **🎧 Gear / Environment Profiles** (sound-only named profiles synced with LAN sharing), **Preset Save / Delete**, and **Per-Device / Per-Track / Per-Album Memory**.
- **Listening Assists & Launch**: **Skip silences (Smart Speed)**, per-track **A–B repeat & speed memory**, **Auto-resume playback on launch** (Settings → General & display), and full parity in LAN sharing (including a sleep timer on the local browser player).

## 4. Subtitles, Transcription, AI & Notes
- **Sidecar & Dual Subtitles**: Automatically loads matching `.srt` / `.vtt` / `.lrc` files in the same folder. Use the `CC` popover to select primary/secondary subtitles and subtitle size.
- **Transcription & AI**: Local Whisper transcription, AI semantic scene search, **AI summary & chapters**, and **AI subtitle translation**. Before using transcription, open Settings → Media tools and set FFmpeg, ffprobe, whisper-cli, and a Whisper model. On Windows, Detect installed tools can fill executables found on PATH, and the official download buttons open setup pages.
- **Bookmarks & Notes**: Add timestamped notes (`B` or Add), edit (`✎`), export as Markdown, or copy for Onigiri Notes.

## 5. Browser & LAN Sharing
1. Open `LAN` → `LAN sharing` in the top bar and pick a network interface.
2. In Settings → **LAN sharing**, choose **HTTP (default)** or **HTTPS**. HTTP connects without certificates and does not encrypt traffic. HTTPS encrypts traffic. Saving a changed protocol while sharing restarts the connection; reconnect devices using the new URL and pairing code in the LAN screen.
   For HTTPS on first connection, compare the server certificate's SHA-256 fingerprint with the desktop's LAN screen before trusting it. Alternatively, select **Save certificate**, transfer the private CA certificate to your device through a trusted channel, verify its displayed fingerprint, and install/trust it in the device's certificate settings. iOS also requires enabling full trust for the installed root certificate. Never accept a mismatching certificate.
3. Scan the QR code or click the URL to copy it, then enter the 6-digit pairing code. An IP address change or certificate renewal can require trusting a new certificate.
4. **Play on this device & Mirror host**: Stream shared media with search, shuffle, repeat, A–B repeat, sound controls, and Media Session lock-screen controls. Toggle **Mirror host** to synchronize track changes, play/pause, speed, and playback position with the host PC in real time (with **Mute audio** for silent video/subtitle/visualizer mirroring and **Resync** for manual alignment).
   Open the speed/gear button at the video's bottom right and choose **Playback Speed** up to 3×. The in-video controls belong to the app, so they do not depend on Safari's fixed native speed choices. Devices without element fullscreen use in-page expansion to keep the speed menu available. OS-provided controls outside the page, such as picture-in-picture controls, are not modified.
5. **Modes in Browser**: Switch tabs in the browser UI to use **Music**, **Relaxation** (10-channel ambient mixer, tones, Brainwave & Binaural beats, L/R Check, custom scene save/delete, seekable ramping, sleep timer), **Meditation** (phase-accurate animated breathing guide, patterns, preset stages & fade, ambient sound, bell timer), and **Workout** (5 exercise programs, 3D/2D movement guide, timer, voice guidance levels). Enable or disable Video, Music, Relaxation, Meditation, and Workout individually in Settings → LAN sharing → **Modes available in LAN & browser**.
6. **Control host & DLNA / SMB network media**: Enable **Host control** for the paired device on the desktop to remotely control playback, host mode switching, queue/playlist selection, sound controls, meditation, workout, and sleep timer, as well as open the **📡 DLNA / UPnP** and **🖧 SMB share** panels in the browser library to discover servers, mount SMB shares, add items, and play immediately (with `DLNA`/`SMB` badges and filtering).

In Settings → LAN sharing, set the default **New device connection lifetime** (2 hours) and **Pairing code lifetime** (10 minutes). The LAN screen shows both expiry times. Use **Reissue code** to invalidate the old code immediately without disconnecting paired devices. For each paired device, use **Reset expiry** to set a new lifetime from now, **Revoke** to disconnect it, or **This device’s share scope** → **Apply share scope** to allow all globally shared items or selected files. Selecting no files denies media access. A scoped device cannot use host controls to select excluded media. Scope reductions and expiry close affected streams and refresh the browser library; downloaded or buffered content cannot be recalled.

## 6. Playlists, Backup & Updates
- **Playlists**: Favorites (`★`), Most Played smart lists, and `.m3u8` export/import.
- M3U exports include full media paths. Imports prefer exact paths and skip ambiguous same-name files rather than playing a different file.
- **Settings & Backup**: Open Settings (`⚙`) for the two-pane configuration dialog, including full **JSON backup export/restore**.
- **Updates & Reinstall**: Open `Help` → `Check for updates` (or Settings → `App updates`) to view release notes, save the installer, apply in-app updates, or **reinstall the same version**.
- Windows in-app updates retain the previous installation, including additional files, in `.onigiri-update-…/previous` next to the application folder. Keep it until you have checked the new version and recovered any files you added. Setup installations receive an updated manifest-based uninstall command and version registration. User-added files are not removed by this uninstall command.
