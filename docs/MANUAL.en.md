# Onigiri Player User Manual (English)

[日本語](MANUAL.ja.md) · [简体中文](MANUAL.zh-CN.md) · [繁體中文](MANUAL.zh-TW.md) · [한국어](MANUAL.ko.md) · [Español](MANUAL.es.md) · [Français](MANUAL.fr.md) · [Deutsch](MANUAL.de.md)

## 1. Playback Modes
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
