# Onigiri Player

[日本語](README.ja.md) · English

Onigiri Player is a desktop app for video and music playback, subtitle and transcript search and translation, relaxation and meditation, and playback and host controls from a browser on your local network. Its interface supports eight languages: Japanese, English, Simplified Chinese, Traditional Chinese, Korean, Spanish, French, and German.

[Official website](https://player.stayhomelab.net/) · [Download the latest release](https://github.com/StayHomeLabNet/Onigiri-Player/releases/latest) · [English manual](docs/MANUAL.en.md) · [Japanese manual](docs/MANUAL.ja.md) · [Release notes (v1.3.5)](docs/RELEASE-NOTES-v1.3.5.md)

Manuals in other languages: [简体中文](docs/MANUAL.zh-CN.md) · [繁體中文](docs/MANUAL.zh-TW.md) · [한국어](docs/MANUAL.ko.md) · [Español](docs/MANUAL.es.md) · [Français](docs/MANUAL.fr.md) · [Deutsch](docs/MANUAL.de.md)

Version 1.3.5 introduces **media thumbnails, List/Square Grid/Compact views, thumbnail sizes, and Detailed/Simple metadata density** across Library, Queue, History, and LAN browser; **SMB folder browsing & clickable DLNA/SMB breadcrumbs**; **Video & Music mode visibility toggles with Auto mode** (full-screen Media view, top-bar Media / AI / Sound buttons, and automatic Video/Music screen switching); and a dedicated **Settings → LAN sharing** tab with **Settings search**.

## Downloads

| OS | CPU | Package and launch method |
| --- | --- | --- |
| macOS | Apple Silicon (arm64) / Intel (x64) | Open the `.dmg` and drag `Onigiri Player.app` to Applications, or extract the `.zip` |
| Windows | x64 / Arm64 | Install with `-Setup.exe`, or extract the `.zip` and open `Onigiri Player.exe` |
| Linux | x64 / Arm64 | Extract the `.tar.gz` as your regular user and run `./onigiri-player`. See the sandbox instructions below if startup is blocked. |

On Windows, keep the extracted runtime alongside the executable. The macOS build has an ad hoc signature. This release does not include a Developer ID signature, notarization, or a Windows Authenticode signature. You can verify the published packages against `SHA256SUMS.txt` in the same release.

## Features

- **Video and music:** Switch between video, music, relaxation, meditation, and workout modes. Includes **Command Palette (`Cmd/Ctrl + K`)**, **Music Quick Browse** (Up next / Albums / Playlists), resizable side panel, Picture-in-Picture (`P`), screenshots (`S`), flipping, 90° rotation, brightness, contrast, saturation, zoom, aspect ratio, **seekbar video thumbnail previews**, auto-hiding stage controls, frame stepping (`,` / `.`), **8 audio visualizer modes** with click-to-fullscreen and auto-hiding HUD, smart speed, and OS media keys.
- **Audio, tuning, and DSP:** Ten-band graphic EQ (12 presets), 6 purpose-built effect presets, A/B compare, effect reset, high- and low-cut filters, compression, Night Mode, Peak Guard, Loudness, reverb (`Room` / `Hall` / `Ambient`) & early reflections, Bass Boost, Clear Voice, Warmth, De-Esser, High Smooth, stereo width, Balance, Mono, L/R Swap, Center Focus, exciter, crossfeed (`Close` / `Studio` / `Wide`), Lo-Fi, Radio, Chorus, Auto-Pan, Phase Invert, output profiles (speakers / headphones / night or low volume), **output device picker with auto-switching profiles**, **ReplayGain / R128 loudness normalization**, **crossfade (0–12 s)**, 432 Hz / 528 Hz tuning, gapless playback at 1× speed, and per-track A–B repeat, **A–B clip export** (MP3/WAV/FLAC/MP4), and speed memory.
- **Subtitles, transcripts, AI, and notes:** Automatically load matching `.srt`, `.vtt`, or `.lrc` files from the same folder; show two subtitle languages at once and adjust their size; **Shadowing mode** (auto-pause after each subtitle line) and **1-click line A–B loop**; transcribe locally; search scenes, translate subtitles, and generate summaries and chapters with AI; add one-key bookmarks (`B`) and timestamped notes, export Markdown, or copy notes for Onigiri Notes.
- **Relaxation, brainwave & meditation:** Synthesize 10 ambient sounds in real time; generate FX-bypassed **Brainwave & Binaural Beats** (Pure, Binaural, Monaural, Isochronic Pulse, `-1 Oct`, Sine/Warm tone, Soft/Sharp pulse) and **Session Ramping** (built-in and custom presets, interactive seekable SVG timeline, meditation sync, and music tuning/play sync); use breathing guides (`4-4`, `4-4-4-4`, `4-7-8`), completed-session history, and a sleep timer.
- **Panic hide, global & custom shortcuts, and system monitor:** Assign any key in **Settings → Shortcuts & panic** to pause playback and cover the screen (black, white, clock, live system telemetry dashboard, custom text, or image), plus **Global panic keys** that work even when the app is inactive. Assign custom one-key shortcuts to 74 actions including Repeat, Shuffle, `1× ⇄ last speed` toggle, 432 Hz / 528 Hz tuning, output profiles, effects, ambience, video flip/rotate, and mode switching. Inspect CPU, GPU, memory, and storage specs in Settings → System info.
- **Workout & voice guidance:** Follow animated WebGL movement demonstrations with a 2D fallback, exercise timing, and voice cues. Use built-in OS speech, **VOICEVOX / AivisSpeech / COEIROINK** (local HTTP APIs), **Kokoro / Piper / Qwen3-TTS** (local neural TTS), or optional cloud engines (Google Cloud TTS / OpenAI TTS).
- **Browser and LAN remote:** Connect a phone or other device with a QR code and six-digit code, or open directly in a desktop browser. Play media on that device (with Media Session, search, shuffle, repeat, A–B repeat, and **Mirror host synchronization / Resync / Mute audio**), use **Relaxation** (10-channel ambient mixer, tones, Brainwave & Binaural beats, scenes, sleep timer), **Meditation** (breathing guide & bell timer), and **Workout** (5 preset programs with voice cues) right in the browser, browse **DLNA/UPnP servers & connect SMB shares** from host-controlled devices (with `DLNA`/`SMB` badges and filtering), or remotely control host playback, mode switching, queue/playlist selection, sound, meditation, workout, and sleep timer. Enable or disable Relaxation, Meditation, and Workout for LAN/browser individually in **Settings → LAN sharing**.
- **DLNA / UPnP & SMB network playback:** Automatically discover DLNA/UPnP media servers on your LAN, browse folders with clickable breadcrumbs, and play items immediately with full AutoEQ, tuning, and FFmpeg conversion support via the built-in Range proxy, or connect to SMB shares (`smb://` / `\\host\share`) to browse folders, play immediately, or register watched folders.
- **Playlists, library, settings, and desktop:** Built-in **pure-Node metadata/artwork/ReplayGain parser** (MP3/FLAC/M4A/OGG/WAV without `ffprobe`), **video/audio thumbnails**, **List / square Grid / Compact views**, **Detailed / Simple info density**, **in-place playlist editing**, **library sorting/filtering/multi-select**, **Auto mode** (hide all modes for automatic Video/Music switching), **watch folders & missing-file relinking**, **system tray residency** & **always-on-top/opacity mini-player**, `.m3u8` import/export, favorites and smart lists, JSON backup/restore, searchable two-pane settings (including dedicated **LAN sharing** tab), online manuals, release notes, and in-app updates.

FFmpeg, ffprobe, whisper.cpp, Whisper models, AI CLIs, and Ollama models are optional external tools. Install and configure only what you need.

## Antigravity CLI Integration

Onigiri integrates with the official Google Antigravity CLI (`agy`) through its documented and supported command-line interfaces, including headless mode.

This integration is designed to delegate user-requested tasks to the official, unmodified Antigravity runtime and present the resulting output within Onigiri applications.

### Integration Principles

- **Official CLI:** Onigiri uses the official Antigravity CLI installed on the user's device, without modifying or bypassing the official runtime.
- **User Authentication:** Users must authenticate with their own Google accounts through Google's official authentication mechanisms.
- **Subscription and Usage Management:** Authentication, model availability, subscription entitlements, usage quotas, and applicable credit consumption are managed by the official Antigravity runtime and Google services.
- **Task-Based Integration:** Antigravity CLI is invoked to perform application-specific tasks or tasks explicitly requested by the user, rather than being repurposed as a raw model proxy or a general-purpose inference backend for external agent loops.
- **Credential Protection:** Onigiri does not extract, intercept, export, or directly reuse Antigravity OAuth tokens or other internal authentication credentials.
- **Usage Limit Compliance:** Onigiri does not intentionally bypass usage quotas, rate limits, access restrictions, or subscription eligibility requirements imposed by Google.
- **No Subscription Sharing or Resale:** Onigiri does not pool, share, redistribute, or resell Antigravity subscription entitlements, nor does it provide them as a shared inference service or general-purpose model API.
- **Data Privacy:** Depending on the requested task, relevant user-provided content may be processed by Google services through the official Antigravity runtime. Users should review Google's applicable privacy and data-handling policies before submitting sensitive or confidential information.

### Terms of Service and Availability

Use of the Antigravity CLI integration is subject to Google's applicable terms of service, additional product-specific terms, usage policies, and subscription conditions.

Users are responsible for ensuring that their use of the integration complies with these requirements.

An eligible Google account or subscription may be required for access to certain models and features. Onigiri does not grant any additional subscription entitlements or guarantee model availability, usage quotas, pricing, or uninterrupted access.

Google may change its terms, supported interfaces, authentication requirements, available models, or usage limits at any time. Accordingly, Onigiri may modify, restrict, suspend, or discontinue this integration when necessary.

### Independence and Disclaimer

Onigiri is an independent third-party software project and is not affiliated with, endorsed by, sponsored by, or officially supported by Google.

The integration does not imply certification or approval by Google.

Google, Google Antigravity, Gemini, and other related names and marks are the property of their respective owners.

### Official References

- [Google Antigravity Additional Terms of Service](https://antigravity.google/terms)
- [Google Antigravity FAQ](https://antigravity.google/docs/faq)
- [Antigravity CLI Headless Mode](https://antigravity.google/docs/cli/headless/)
- [Google Terms of Service](https://policies.google.com/terms)
- [Google Privacy Policy](https://policies.google.com/privacy)

## Run and build from source

You can run `app/` with Electron 45.6.1. On macOS, the build script packages all three platforms and verifies the downloaded Electron archives against official SHA-256 hashes.

The Linux launcher uses Chromium's sandbox. On a desktop that blocks unprivileged user namespaces, an administrator can install the matching helper from this build's verified archive using `sudo install -D -o root -g root -m 4755 sandbox/chrome-sandbox /usr/lib/onigiri-player/45.6.1/chrome-sandbox`. Run `./onigiri-player` as your regular user. Use a trusted, verified archive before installing the privileged helper.

Windows Setup requires an empty destination. For a previous Setup installation, back up personal files from the old program folder and install into a separate empty folder. The legacy uninstaller can delete the entire old program folder.

In-app Windows updates preserve the complete previous folder in `.onigiri-update-…/previous` beside the installation. Recover additional files from there after checking the new version. Setup updates also refresh the installed version and use a new manifest-based uninstaller that removes only shipped files.

```sh
./scripts/build-mac-windows.sh
node --test scripts/test-*.cjs
```

To include real media conversions in the tests, set `ONIGIRI_TEST_FFMPEG` and `ONIGIRI_TEST_FFPROBE` to the respective executable paths. The LAN tests temporarily use a non-loopback IPv4 interface.

Set `ONIGIRI_TEST_POWERSHELL` to a PowerShell executable to exercise update ZIP extraction, backup preservation, rollback, and manifest-based uninstall. These tests replace registry and shortcut access with isolated test objects; Windows-specific integration still requires a Windows machine.

Onigiri Player is licensed under the [MIT License](LICENSE). The packages include Electron and Chromium license documents. QR code generation uses Kazuhiko Arase's MIT-licensed implementation; see the [bundled license](app/vendor/QR-LICENSE.txt).
