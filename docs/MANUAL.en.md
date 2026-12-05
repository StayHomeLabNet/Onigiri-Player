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

Switch between four modes from the top bar:
- **Video**: Local/URL/YouTube playback, dual subtitles, Picture-in-Picture (`P`), PNG screenshot (`S`), and video adjustments (mirror, 90° rotate, brightness, contrast).
- **Music**: Cover art, synced lyrics, real-time spectrum visualizer, 1× gapless playback, and library grouping.
- **Relaxation**: Mix music with 5 synthesized ambient sounds (Rain, Fireplace, Wind, Ocean, Brown noise), 12 tone frequencies, and a fade-out sleep timer.
- **Meditation**: Choose 3 breathing patterns (`4-4`, `4-4-4-4` Box, `4-7-8` Relax), interval bells, and track completed sessions and total minutes.

## 2. Keyboard Shortcuts (`?` to view)
| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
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

## 3. Sound, Tuning & Output Profiles
- **Output Profiles**: One-click switching between `Speaker`, `Headphones`, and `Night`.
- **10-band EQ & DSP**: Presets, Pure Direct, Low/High cut, Compressor, Reverb, Stereo width, Exciter, Crossfeed, and 432Hz/528Hz tuning.
- **Listening Assists**: **Skip silences (Smart Speed)** and automatic per-track **A–B repeat & playback speed memory**.

## 4. Subtitles, Transcription, AI & Notes
- **Sidecar & Dual Subtitles**: Automatically loads matching `.srt` / `.vtt` / `.lrc` files in the same folder. Use the `CC` popover to select primary/secondary subtitles and subtitle size.
- **Transcription & AI**: Local Whisper transcription, AI semantic scene search, **AI summary & chapters**, and **AI subtitle translation**. Before using transcription, open Settings → Media tools and set FFmpeg, ffprobe, whisper-cli, and a Whisper model. On Windows, Detect installed tools can fill executables found on PATH, and the official download buttons open setup pages.
- **Bookmarks & Notes**: Add timestamped notes (`B` or Add), edit (`✎`), export as Markdown, or copy for Onigiri Notes.

## 5. Browser & LAN Sharing
1. Open `LAN` → `LAN sharing` in the top bar and pick a network interface.
2. Scan the QR code or click the URL to copy it, then enter the 6-digit pairing code.
3. **Play on this device**: Stream shared media with search, shuffle, repeat, sound controls, and Media Session lock-screen controls.
4. **Control host**: Enable **Host control** for the paired device on the desktop to remotely control playback, queue/playlist selection, sound controls, and sleep timer.

## 6. Playlists, Backup & Updates
- **Playlists**: Favorites (`★`), Most Played smart lists, and `.m3u8` export/import.
- **Settings & Backup**: Open Settings (`⚙`) for the two-pane configuration dialog, including full **JSON backup export/restore**.
- **Updates & Reinstall**: Open `Help` → `Check for updates` (or Settings → `App updates`) to view release notes, save the installer, apply in-app updates, or **reinstall the same version**.
