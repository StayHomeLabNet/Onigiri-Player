# Onigiri Player Complete User Manual (English)

[日本語](MANUAL.ja.md) · [简体中文](MANUAL.zh-CN.md) · [繁體中文](MANUAL.zh-TW.md) · [한국어](MANUAL.ko.md) · [Español](MANUAL.es.md) · [Français](MANUAL.fr.md) · [Deutsch](MANUAL.de.md)

---

## Table of Contents

1. [Basics, Layout, and Playback Modes](#1-basics-layout-and-playback-modes)
2. [Library, Queue, and DLNA / SMB Network Playback](#2-library-queue-and-dlna--smb-network-playback)
3. [Video and Music Playback](#3-video-and-music-playback)
4. [Sound and Tuning Tab (Complete Guide)](#4-sound-and-tuning-tab-complete-guide)
5. [Subtitles, Transcripts, AI, and Notes (AI and Search Tab)](#5-subtitles-transcripts-ai-and-notes-ai-and-search-tab)
6. [Relaxation, Brainwave Tones, Meditation, and Workout](#6-relaxation-brainwave-tones-meditation-and-workout)
7. [LAN Sharing, Mobile Remote, and Mirroring](#7-lan-sharing-mobile-remote-and-mirroring)
8. [Settings, Shortcuts, Panic Hide, Backup, and Updates](#8-settings-shortcuts-panic-hide-backup-and-updates)

---

## 1. Basics, Layout, and Playback Modes

### Four Main Areas
1. **Top Header Bar**:
   - **Mode Tabs**: Switch between `Video`, `Music`, `Relaxation`, `Meditation`, and `Workout`.
   - **＋ Open files (`▾` menu)**: Open files, add to library, register folders, connect DLNA/UPnP or SMB shares, and play URLs or clipboard links.
   - **Settings Presets**: Recall saved sound and playback presets in one click.
   - **LAN**: Open the LAN sharing dialog or launch the browser view.
   - **Search (`Cmd/Ctrl + K`)**: Open the **Command Palette** to search and run tracks, playlists, scenes, modes, tunings, and settings from the keyboard.
   - **View**: Switch control level (`Simple`, `Standard`, `Advanced`), color theme, and UI language.
   - **⚙ Settings / Side Panel Toggle**: Open the two-pane settings dialog, and cycle the side panel between **Open → Full width → Hidden**.
2. **Main Stage (Left)**: Displays video playback, music cover art & visualizer, relaxation mixer, meditation guide, or workout demonstrations.
3. **Side Panel (Right)**: Switch between **Media**, **AI and search**, and **Sound and tuning**. Drag the left edge to resize the panel, or double-click to reset its width.
4. **Bottom Transport Bar**: Play/Pause, Previous/Next, Stop, Clear, seekbar (with video thumbnail previews, chapters, and A–B markers), playback speed, subtitles (`CC`), volume, and fullscreen toggle.
   - In **Advanced** mode, **Seek back 10s (`↺ 10s`)** and **Seek forward 10s (`10s ↻`)** buttons appear beside Play/Pause, along with Shuffle, Repeat, Timestamped Note, and Sleep Timer controls.

### Auto Mode (Dedicated Media Player View)
- In **Settings → General & display → Mode visibility**, click **Auto mode** (or uncheck all five modes) to enable **Auto mode**.
- **When idle**: The mode switcher bar hides, and the **Media** view fills the entire window with `Library`, `Up next`, `Playlists`, and `History` across the top. You can configure the default library view for Auto mode in Settings (defaults: `Tracks`, `Name`, `↑`, `All`, `Grid`, `Medium`, `Detailed info`).
- **During playback**: Automatically switches to the **Video** screen for video files/YouTube or the **Music** screen for audio files.
- **Top-bar Quick Buttons**: In Auto mode, **Media**, **AI and search**, and **Sound and tuning** buttons appear next to `Onigiri Player` in the header so you can switch panels at any time (clicking **Media** again while playing toggles between full-screen Media view and the active playback view).

---

## 2. Library, Queue, and DLNA / SMB Network Playback

### Loading Media & Built-in Metadata Parsing
- Drag and drop files onto the window or use **＋ Open files**.
- **Built-in Fast Parser**: Without needing `ffprobe`, the built-in Node.js parser extracts title, artist, album, duration, embedded cover art, and ReplayGain tags from MP3, FLAC, M4A, OGG, and WAV files.
- **Automatic Video Thumbnails**: Representative frames are captured in the background and cached for Library, Queue, and History entries.

### View Modes, Sizes, Info Density, and Sorting
Customize the Library and Queue views from their top toolbars:
- **View Mode**:
  - **List**: Clean vertical rows with thumbnails, titles, and metadata.
  - **Grid**: Square (`1:1`) full-bleed thumbnail cards with overlaid gradient titles and metadata (hover to show action buttons).
  - **Compact**: Text-only rows to fit more tracks on screen.
- **Thumbnail Size**: `Small`, `Medium`, or `Large`.
- **Info Density**:
  - **Detailed info**: Shows title, duration, artist, album, file format, play count, and source badges (`DLNA` / `SMB`).
  - **Simple info**: Shows only the title and duration.
- **Group, Sort & Filter**:
  - **Group**: `Tracks`, `Artists`, or `Albums`.
  - **Sort & Direction (`↑` / `↓`)**: `Name`, `Recently added`, `Most played`, `Duration`, `Favorites first`, or `Format`.
  - **Filter**: `All`, `Video`, `Audio`, `Favorites`, `Not in playlist`, `Missing files`, plus keyword search.
- **Bulk Actions**: Use checkboxes to select multiple items for batch queuing, adding to playlists, or removal. Right-click the Library navigation button to **Add all to queue**.

### Playlists, Watch Folders & Relinking
- **In-place Playlist Editing**: Reorder or remove tracks directly inside playlists, and import/export `.m3u8` files (M3U import prioritizes exact full-path matching and skips ambiguous filenames).
- **Watch Folders & Missing-file Relinking**: Register folders in **Settings → General & display** to scan automatically on launch, and relink moved files when needed.

### DLNA / UPnP & SMB Network Shares
- **DLNA / UPnP**: Open `＋ Open files → Open DLNA / UPnP server` to discover LAN media servers (NAS, UMS, etc.). Playback routes through the built-in Range proxy so **AutoEQ, tuning, and FFmpeg conversion** work seamlessly.
- **SMB Shares**: Open `＋ Open files → Connect SMB share` (`smb://host/share` or `\\host\share`). Once connected, browse folders inside the dialog, play files immediately, or add selected items / entire folders (with optional watch-folder registration).
- **Clickable Breadcrumbs**: In both DLNA/UPnP and SMB browsers, click any folder segment in the top path bar to jump directly back to that level.

---

## 3. Video and Music Playback

### Video Playback Features
- **Video Adjustments (`☀` on stage)**: Adjust **Mirror (flip)**, **Rotate 90°**, **Brightness**, **Contrast**, **Saturation**, **Zoom**, and **Aspect ratio** (`Auto`, `16:9`, `4:3`, `21:9`, `Fill`) in real time.
- **Seekbar Thumbnail Previews**: Hover over the seekbar to preview video frames and timestamps.
- **Frame Stepping, Screenshots & PiP**: Step frame-by-frame while paused using `,` / `.`, save PNG screenshots with `S`, and open Picture-in-Picture with `P`.
- **YouTube & HTTPS URLs**: Open via the `🔗` button or the URL bar on the empty stage (including one-click **Play from clipboard**).

### Music Playback Features
- **Quick Browse (Left Card)**: Switch between **Up next**, **Albums**, and **Playlists** directly inside the Music view.
- **8 Real-Time Audio Visualizers**: Choose from 8 visualizer styles; click the visualizer to expand it full-screen with an auto-hiding translucent HUD.
- **Gapless Playback at 1× & Crossfade**: Enable `Gapless audio at 1×` for seamless transitions between live or classical tracks, or set `Crossfade (s)` (`0–12 s`) in Playback settings.
- **Synced Lyrics & Tag Editing**: Display `.lrc` lyrics in sync, swap cover art, and edit artist/album metadata.
- **Brainwave Sync**: Link the brainwave tone bar to track tuning (`Follow tuning`) and playback state (`Follow play`).

---

## 4. Sound and Tuning Tab (Complete Guide)

The **Sound and tuning** tab (opened from the side panel, header slider icon, or Auto mode top bar) brings together everyday listening presets and full mastering-grade DSP tools.

> [!TIP]
> **Recommended Layout**: Click the **Side panel toggle** in the header to switch to **Full width**. The Sound and tuning tab expands into a **2-column studio console** with tuning, meters, analyzers, and mastering on the left, and EQ/spatial effects on the right.
> **Double-click any slider** to reset that parameter back to its default value.

### 4-1. Top Toolbar, Comparison & Gear Profiles
1. **EQ Preset Selector**: Choose from `Flat`, `Classical`, `Pop`, `Jazz`, `Rock`, `Vocal`, `Acoustic`, `Bass boost`, `Late night`, `Podcast / Speech`, `Live`, `Lo-Fi`, or `Custom`.
2. **Sound Effects (Master ON/OFF)**: Enable or disable all sound processing at once.
3. **Pure Direct**: Bypasses all DSP stages (EQ, spatial, dynamics, IR) for an unmodified signal path (`Bit-Transparent / Pure Direct` badge lights up in the Master tab).
4. **A/B Compare & Gain-Matched A/B**:
   - Click **A/B Compare** to toggle instantaneously between your processed sound (A) and bypassed original (B).
   - Enable **Gain-matched A/B** to automatically level-match loudness differences so louder presets don't bias your comparison.
5. **ABX Test**: Launch a blind ABX listening test to verify whether you can reliably distinguish A from B.
6. **Reset Effects**: Resets spatial/dynamics/mastering effects while keeping your 10-band EQ curve intact.
7. **🎧 Gear / Environment Profiles (Sound only)**:
   - Save and switch **sound-only** profiles named after your headphones, IEMs, or speakers (playback speed and per-track settings are unaffected; synced with LAN sharing).

### 4-2. Tuning, Output Profiles & Memory
- **Tuning Presets**: `Original (A4 = 440 Hz)`, `Baroque (A4 = 415 Hz)`, `Classical (A4 = 430 Hz)`, `Verdi (A4 = 432 Hz)`, `French (A4 = 435 Hz)`, `Orchestra (442 Hz / 443 Hz)`, `Solfeggio (C5 = 528 Hz)`, or `Custom (Hz / cents)`.
- **Tuning Mode**:
  - **Pure resampling (Best quality / Varispeed)**: Adjusts playback rate slightly without pitch-shifting artifacts or phase smearing (ideal for music listening, e.g., 440→432 Hz is only `-1.82%`).
  - **Preserve tempo (High precision)**: Changes pitch while keeping tempo unchanged using the Signalsmith Stretch engine (supports 16-tap Standard / 64-tap Kaiser Ultra resampling and Formant Preservation).
- **Advanced Tuning & Auto-Detect A4**: Set **Target A4 (Hz)** (`400–466 Hz`), **Source A4 (Hz)**, and **Semitones** (`-12` to `+12`), or click **Auto-detect A4** to measure the playing track's reference pitch in real time.
- **Level Normalization**: Automatically normalizes track volume using ReplayGain / EBU R128 metadata.
- **Output Profiles & Device Auto-Switch**: Quick-switch between `Speaker`, `Headphones`, and `Night` profiles, select your **Output device**, enable **Auto-switch profile per device**, and save profiles per output device, track, or album.

### 4-3. Sub-tab ①: EQ & Response (`EQ & Response`)
1. **10-Band Graphic EQ (GEQ)**: Adjust `31 Hz` to `16 kHz` (`-12 dB` to `+12 dB`).
2. **16-Band Parametric EQ (PEQ) & AutoEQ**:
   - Enable PEQ and optionally toggle **Linear Phase FIR** for zero phase shift.
   - Drag points directly on the **Interactive Response Graph** or fine-tune with the quick gain slider below it.
   - Per-band controls: `ON`, `Type` (`Peaking`, `LowShelf`, `HighShelf`, `Notch`, `HighPass`, `LowPass`, `AllPass`), `Hz`, `dB`, `Q`, `Ch` (`Stereo`, `Mid`, `Side`, `Left`, `Right`), and `Dyn` (**Dynamic PEQ** threshold/range).
   - **Built-in Headphone / IEM Database (98 models)**: Search by brand/model (e.g., `AirPods`, `WH-1000XM5`, `HD 650`) and click **Apply** to load the corresponding AutoEQ PEQ curve and preamp.
   - **AutoEQ Import**: Import Equalizer APO `.txt` files directly.
3. **Personal Hearing Calibration (Audiogram EQ)**: Independently adjust Left and Right (`-12 dB` to `+12 dB`) across `250 Hz`, `500 Hz`, `1 kHz`, `2 kHz`, `4 kHz`, and `8 kHz` with built-in test tones.

### 4-4. Sub-tab ②: Spatial & FX (`Spatial & FX`)
Each collapsible group shows an active-feature count badge.
- **Effect Presets (6 presets)**: Apply curated effect chains in one click.
- **1. Basic, Spatial, Crossfeed & Binaural**:
  - `Low cut` / `High cut`, `Bass boost`, `Clear voice`, `Reverb` (`Room` / `Hall` / `Ambient`) & `Early reflections`, `Stereo width` (`0–150%`), `High-freq exciter`.
  - **Crossfeed (`0–100%`)**: Blends delayed, frequency-shaped L/R crosstalk (`Standard`, `BS2B`, `Jan Meier`, `Chu Moy`; `Close` / `Studio` / `Wide` distance; `30–60°` speaker angle; `400–1500 Hz` cutoff) to reduce headphone listening fatigue.
  - **Virtual Listening Room & Precision ITD**: Select `Nearfield`, `Studio`, or `Large floorstanding`, and tune **Head circumference**, **Speaker distance**, and **Room absorption**.
- **2. Dynamics, Multiband & Transients**:
  - `Bass Mono Maker` (`50–250 Hz` mono bass), `3-Band Multiband Dynamics` (compress/expand Low, Mid, High), `Night mode`, `Compressor` & `Parallel Comp Mix (Dry/Wet)`, `Peak guard`, `Transient Attack / Sustain` (`-100%` to `+100%`), and `Resonance Suppressor` (dynamic Soothe-style resonance taming).
- **3. Soundstage, Imager & Time Alignment**:
  - `4-Band Stereo Imager` (`<150 Hz`, `150–2.5 kHz`, `2.5–10 kHz`, `>10 kHz`, `0–200%`), `Harmonic Resonator` (amount & fundamental `100–1000 Hz`), `L/R Time Alignment` (`-5.00` to `+5.00 ms` in `0.01 ms` steps + `Right Ch Phase Invert`), `Center focus`, `L/R balance`, `Mono`, `Swap L/R`, and `Phase invert`.
- **4. Tone & Creative Effects**:
  - `Warmth`, `De-esser`, `High-freq smooth`, `Loudness`, `Lo-Fi / Tape`, `Soft chorus`, `Auto-pan`, and `Radio`.

### 4-5. Sub-tab ③: Metering, IR & Mastering (`Metering, IR & Mastering`)
1. **Signal Path & Precision Meters**:
   - **Live Signal Path & DSP Chain Reordering**: Drag or click `◀▶` on `PEQ`, `Harmonics`, `Dynamics`, `Spatial`, and `IR` chips to customize the DSP processing order.
   - **Meters**: ITU-R BS.1770-4 **LUFS-M / LUFS-I**, **True Peak (dBTP)**, **DR / Crest**, **Phase Correlation**, and **Goniometer**.
2. **Room EQ Microphone Sweep Wizard & Diagnostic Bench**:
   - **Room EQ Wizard**: Plays a 30 Hz–16 kHz sweep through your speakers and records via microphone to generate an 8-band inverse room-correction PEQ.
   - **Diagnostic Bench**: Generate `Sine Sweep (20Hz–20kHz)`, `Pink / White Noise`, `Left / Right Channel ID`, `In-Phase / Out-of-Phase Polarity Check`, and `-60 / -80 dBFS` low-level resolution tones.
3. **Audio Analyzers**:
   - **Hi-Res Spectrogram**: Verify whether high-resolution audio extends cleanly above 22 kHz.
   - **Clipping & DR Timeline**: Track dynamic range and peak clipping over time.
   - **A4 Pitch Timeline**: Monitor pitch drift and apply the detected A4 frequency in one click.
4. **Mastering, IR & Upsampling Engine**:
   - `Integer Upsampling` (`Off`, `2×`, `4×`), `Digital Filter` (`Linear Phase Sharp/Slow`, `Minimum Phase`, `Apodizing`), `Dither & Noise Shaping` (`TPDF` / `Psychoacoustic Shaping`, `16/20/24-bit`), `Target LUFS Auto-Leveler` (`-14`, `-16`, `-18`, `-23 LUFS`), `Lookahead True-Peak Limiter` & ceiling, `Tube (Even)` / `Tape (Odd)` harmonics with `1×/2×/4×` oversampling & parallel mix, `De-clipper`, `Built-in Studio IR (5 presets)` & `Custom IR (.wav/.flac/.sofa)` with mix/pre-delay, `ISO 226 Dynamic Loudness`, `64-tap Kaiser Ultra Resampler`, `Formant Preservation`, and `Native Sample Rate Auto-Follow`.

### 4-6. Playback Settings (Collapsible Card)
- Fine speed (`0.25×–3.00×`), `Skip silences (Smart Speed)`, `Preserve pitch`, `Subtitle offset (s)`, `Audio delay (s)`, `Switch fade (ms)`, `Crossfade (0–12 s)`, `A–B repeat`, and **Export A–B clip** (`MP3`, `WAV`, `FLAC`, `MP4` via FFmpeg).

### 4-7. Recommended Recipes
- **Fatigue-free Headphone Listening**: Load your model from the **98-model Headphone DB** in `EQ & Response`, then set **Crossfeed** to `25–35%` (`BS2B` or `Jan Meier`) in `Spatial & FX`.
- **Audiophile 432 Hz / 528 Hz Playback**: Select `A4 = 432 Hz` or `C5 = 528 Hz` and set Tuning mode to **Pure resampling (Best quality)**.
- **Clear Dialogue & Language Learning**: Select the `Podcast / Speech` EQ preset, raise `Clear voice` (`30–50%`), enable `Night mode`, and turn on `Skip silences`.

---

## 5. Subtitles, Transcripts, AI, and Notes (AI and Search Tab)

Switch between **Browse**, **Subtitles & transcripts**, and **Scene search & notes** in the **AI and search** tab.
- **Auto-loading & Dual Subtitles**: Matching `.srt`, `.vtt`, or `.lrc` files in the same folder load automatically. Choose primary/secondary subtitle tracks and size (`Small`, `Medium`, `Large`) in the `CC` menu.
- **Language Learning**: Enable **Shadowing** in the `CC` menu to auto-pause after each line, use `R` to replay the previous line slowly, or loop any subtitle line as A–B.
- **Local Transcription (Whisper)**: Configure `FFmpeg`, `ffprobe`, `whisper-cli`, and a Whisper model in **Settings → Media tools** (Windows includes **Detect installed**).
- **AI Search, Summary & Translation**: Configure OpenAI/Anthropic/Gemini API keys, Ollama, Google Cloud ADC, or CLI integration in **Settings → AI connections** to run semantic scene search, chaptered summaries, and subtitle translation.
- **Timestamped Notes & Bookmarks**: Press `B` to add a quick bookmark, edit notes (`✎`), export Markdown, or copy formatted notes for Onigiri Notes.

---

## 6. Relaxation, Brainwave Tones, Meditation, and Workout

- **Relaxation**: Mix 10 real-time ambient channels and 12 tones with your music, enable FX-bypassed **Brainwave & Binaural Beats** (`Pure`, `Binaural`, `Monaural`, `Isochronic`, `-1 Oct`, tone/pulse shaping), run **Session Ramping** (seekable SVG timeline, custom presets, sleep sync), and save custom scenes.
- **Meditation**: Follow 8 breathing presets or custom timings with a phase-synchronized breathing circle, stage prompts, ramping sync, interval bells, and session history.
- **Workout & Voice Guidance (TTS)**: Use 5 exercise programs with WebGL 3D / 2D movement guides and voice cues powered by OS speech, **VOICEVOX**, **AivisSpeech**, **COEIROINK v2**, **Kokoro / Piper / Qwen3-TTS**, or cloud TTS.

---

## 7. LAN Sharing, Mobile Remote, and Mirroring

1. Open `LAN → LAN sharing` in the header, choose a network interface, and scan the QR code or enter the 6-digit pairing code.
2. **HTTP / HTTPS**: Configure in **Settings → LAN sharing**. Verify the SHA-256 certificate fingerprint on HTTPS first connection (or export/install the CA certificate).
3. **Play on this device & Mirror host**: Stream shared media on your phone with search, shuffle, repeat, A–B repeat, Media Session lock-screen controls, and sound controls. Enable **Mirror host** to synchronize track, play/pause, speed, and position with the PC in real time (use **Mute audio** on mobile when listening on PC speakers, or **Resync** to snap positions).
4. **Browser Modes**: Use **Music**, **Relaxation**, **Meditation**, and **Workout** directly in the browser; toggle availability per mode in **Settings → LAN sharing → Modes available in LAN & browser**.
5. **Control Host & DLNA / SMB**: Grant **Host control** per device to remotely control playback, modes, sound, and browse/add DLNA/UPnP and SMB shares.
6. **Lifetimes & Share Scopes**: Configure default connection/code lifetimes in **Settings → LAN sharing**, and reissue codes, extend/revoke devices, or restrict per-device shared files in the LAN dialog.

---

## 8. Settings, Shortcuts, Panic Hide, Backup, and Updates

- **Two-Pane Searchable Settings (`⚙`)**: Use **Search settings…** to jump to any setting card across General & display, LAN sharing, Shortcuts & panic, Media tools, AI connections, YouTube, Voice guidance, Data & backup (JSON export/import), System info, and App updates.
- **Panic Hide & 74 Custom Shortcuts**: Assign **Panic keys** and **Global panic keys** (active even when unfocused) to pause and cover the screen (black, white, clock, live system monitor, custom text/image), and map custom keys to 74 actions (including video flip/rotate, tab/view switching, crossfeed/crossfade/gapless toggles, and A4 auto-detection).
- **Built-in Keyboard Shortcuts (`?`)**: `Space` (Play/Pause), `Cmd/Ctrl + K` (Command Palette), `←`/`→` (`±5s`), `↑`/`↓` (Volume), `M` (Mute), `F` (Fullscreen), `[`/`]` (Speed `±0.1×`), `,`/`.` (Frame step), `R` (Replay line), `B` (Bookmark), `P` (PiP), `S` (Screenshot), `?` (Help).
- **In-App Updates & Reinstall**: Check `Help → Check for updates` (or Settings → App updates) to view release notes, update in-place, or reinstall the current version.
