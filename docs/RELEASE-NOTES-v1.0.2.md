# Onigiri Player v1.0.2

## Security and reliability refresh

- Windows Setup requires an empty destination. Its uninstaller removes the files shipped by Setup individually. For an older installation, back up personal files from the program folder before using its uninstaller.
- Linux distribution now includes a sandbox-aware launcher. The README explains the administrator-installed helper for desktops where unprivileged user namespaces are restricted.
- Fixed language selection in local transcription.
- LAN sharing now explains that HTTP traffic is unencrypted and should be used only on a trusted private network.
- Local AI connections accept loopback endpoints only.
- Updated the bundled runtime to Electron 45.6.1.

If you already use v1.0.2, download the refreshed package below or use **Reinstall this version** on supported portable installations.

## Highlights

- Added copy and Markdown export for AI summaries, chapters, and translated subtitle results.
- Added major transcription language choices and custom ISO 639-1/639-2 language code input.
- Clarified that YouTube playback time and local transcription are unavailable for YouTube videos.
- Disabled bookmark controls for YouTube playback, with an explanation shown to users.
- Improved the expanded transport bar with icon-based repeat, sleep timer, and timestamped-note controls.
- Rebalanced the visualizer's frequency bands so quiet and high-frequency content is easier to see.
- Improved transient status notifications so bookmark confirmations do not remain indefinitely.

This release is provided as portable archives and installers where the build environment supports them.
