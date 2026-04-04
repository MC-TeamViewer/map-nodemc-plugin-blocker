# NodeMC nodes blocker

This directory is intentionally separate from `Minecraft-TeamViewer-Web-Script`.

## Files

- `nodemc-nodes-blocker.user.js`: Tampermonkey userscript for `map.nodemc.cc`

## What it does

- Blocks same-origin `/nodes/*.json` requests with a fake success JSON response
- Removes the injected `nk-*` nodes UI after it appears
- Can optionally block the repeated timer-based remount path

## Modes

Edit the top of `nodemc-nodes-blocker.user.js`:

```js
const BLOCK_MODE = 'safe';
```

- `safe`: default, blocks data loading and cleans UI
- `aggressive`: also blocks matching `setInterval` / `setTimeout` callbacks

## Install

Install `nodemc-nodes-blocker.user.js` in Tampermonkey, then open:

- `https://map.nodemc.cc/`
- `http://map.nodemc.cc/`

## Verification

- `nodes/*.json` should no longer load successfully from the real backend
- `地图样式` / `意识形态` related `nk-*` UI should not remain on screen
- squaremap base map and unrelated overlays should continue to work
