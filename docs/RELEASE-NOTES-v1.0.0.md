# Onigiri Player v1.0.0

Onigiri Player v1.0.0 is the first major release bringing together video/music playback, advanced DSP audio processing, AI-assisted search & transcription, relaxation & meditation tools, and LAN browser remote control.

### Highlights

- **Redesigned Settings & Update Center**: Two-pane settings modal matching Onigiri Editor (`General & display`, `Media tools`, `AI connection`, `YouTube`, `Data & backup`, `App updates`), plus an integrated release-notes viewer, installer saver, version skip, and same-version reinstall support.
- **Help Menu & Multilingual Online Manuals**: Added a Help menu with direct links to the Online Manual in all 8 supported languages (`ja`, `en`, `zh-CN`, `zh-TW`, `ko`, `es`, `fr`, `de`), Keyboard Shortcuts (`?`), and Check for Updates.
- **LAN Sharing & Mobile Control Host**: Auto-refreshing paired device list with device names, clickable copyable LAN URL, iOS Safari auto-zoom prevention, full Sound Controls & Sleep Timer & Queue/Playlist selection from Control host, Fireplace/Ocean/Brown noise ambience, and Media Session lock-screen controls.
- **Video & Music Playback**: Picture-in-Picture (`P`), PNG screenshot capture (`S`), video mirror/90° rotation/brightness/contrast adjustments, frame stepping (`,` / `.`), real-time spectrum visualizer, Smart Speed (skip silences), favorites (`★`) with smart lists, per-track A–B repeat & speed memory, `.m3u8` import/export, and OS media key integration.
- **Subtitles, Transcription & AI**: Automatic sidecar subtitle loading (`.srt` / `.vtt` / `.lrc`), dual subtitles, subtitle size options, live auto-scrolling transcript panel, quick bookmarks (`B`), note editing, AI transcript summary & chapters, and AI subtitle translation.
- **Relaxation, Meditation & Backup**: 4-4 / Box (4-4-4-4) / 4-7-8 breathing patterns, meditation session counter, Ocean & Brown noise synthesis, output audio profiles (`Speaker`, `Headphones`, `Night`), and full JSON backup export/restore.

### Verification

- `node --test scripts/test-*.cjs`: 23 passed, 0 failed (1 skipped when `ONIGIRI_TEST_FFMPEG` / `ONIGIRI_TEST_FFPROBE` are not set).
- `SHA256SUMS.txt` includes SHA-256 digests for all macOS (`.dmg` / `.zip`, `arm64` & `x64`), Windows (`-Setup.exe` / `.zip`, `arm64` & `x64`), and Linux (`.tar.gz`, `arm64` & `x64`) release packages.
