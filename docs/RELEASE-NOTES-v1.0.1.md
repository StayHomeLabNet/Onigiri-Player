# Onigiri Player v1.0.1

### Highlights

- Added Windows media tool setup assistance in Settings → Media tools.
- Added PATH detection for `ffmpeg`, `ffprobe`, and `whisper-cli`.
- Added links to the official FFmpeg, whisper.cpp, and Whisper model resources.
- Added file chooser buttons and a step-by-step Windows setup guide for each media tool.
- Added local Whisper transcription setup guidance to the Japanese and English manuals.
- Added the Antigravity CLI integration documentation to the Japanese and English README files.

### Verification

- `node --test scripts/test-*.cjs`
- JavaScript syntax checks for the updated main, renderer, preload, and media tool files.
