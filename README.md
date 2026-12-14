# Pulse — Browser Drum Machine

A small 16-step drum machine that runs entirely in your browser. Make a beat with kick, snare, closed hat, and open hat, then play it with synthesized Web Audio sounds.

## Why use it
It generates rhythmic background sound to improve concentration and productivity. Enhancements made to increase customizability and functional options for the background music to keep the vibe going.

## Run locally

GitHub's file viewer shows `index.html` as source; it does not run the app. To preview locally, open `index.html` in a modern browser. No build step, packages, or server are required. Press **Play** to start audio (browsers require a user gesture before playing sound).

## Publish with GitHub Pages

The Pages workflow deploys the site on pushes to `main`. Enable it once in the repository's **Settings → Pages** by selecting **GitHub Actions** as the build and deployment source. The site will then be available at <https://zwang33ext.github.io/browser-drum-machine/>. GitHub Pages sites are publicly accessible by default.

## Features

- 16-step sequencer with four synthesized drum voices
- Switchable drum-score view with percussion notation for reading the pattern
- Custom audio sample track: choose a bundled sound effect or upload and preview your own, adjust its volume independently, then sequence it alongside the drums (saved locally in your browser)
- Adjustable tempo, master volume, and custom sound volume
- Randomize and clear pattern controls, with optional automatic randomization of the four built-in drum tracks every four loops (custom sound steps are preserved)
- Pattern saved in local browser storage
- Spacebar play/pause shortcut
- Responsive layout and keyboard-accessible controls
