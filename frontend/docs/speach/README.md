# SPEACH! Frontend

*Beyond Words. Within Reach.*

SPEACH! is a website that recognizes **ASL fingerspelling** (letters A–Z and numbers 0–9) through a webcam and turns it into text, with a friendly peach mascot. This folder contains the complete **frontend**, written in plain HTML5, CSS3 and vanilla JavaScript. It has no frameworks, no build step and no package installs.

> **Status:** the UI, camera, speech bubble and controls work. The connection to the trained ML model is **prepared but not yet connected or tested.** The translator page runs in a clearly labelled **practice (mock) mode** until it is. See **INTEGRATION.md**.

---

## Run it locally

Webcams only work on `localhost` or `https://`, so serve the folder with any static server.

**Python (already on most computers):**

```bash
cd speach
python -m http.server 8000        # on some systems: python3 -m http.server 8000
```

Then open **http://localhost:8000** in Chrome, Edge, Firefox or Safari.

Other options:

- VS Code or Cursor: install **Live Server**, right-click `index.html`, and choose **Open with Live Server**.
- Node: `npx serve .`

You can open `index.html` by double-clicking, but the browser may block the camera on the translator page.

### Try it without the model

1. Click **START** on the welcome page.
2. On the translator page, click **Start camera** and allow access, or click **No camera? Try the practice demo**.
3. A yellow **Practice mode** badge shows that the letters are simulated. The peach spells HELLO so you can see the flow.

---

## Project structure

```
speach/
├── index.html            Page 1: welcome screen (wordmark, tagline, mascot, START)
├── translator.html       Page 2: laptop with live webcam, peach, speech bubble, controls
├── css/
│   ├── style.css         Shared styles: fonts, brand color/type variables, garden scene,
│   │                     welcome page, START button, page-transition wipe, reduced motion
│   └── translator.css    Page 2 only: laptop frame, camera screen and badges,
│                         peach + status bubble, speech bubble, buttons, responsive layout
├── js/
│   ├── main.js           Shared: peach page-wipe transition for START/Home links,
│   │                     gentle pointer parallax on page 1
│   ├── translator.js     Page 2 UI: start/stop webcam, permission errors,
│   │                     building the message (add/space/delete/clear/copy),
│   │                     mascot status messages, hop and sparkles
│   └── ai-integration.js The bridge to the ML system (window.SpeachAI): config,
│                         frame capture, HTTP/WebSocket/custom/mock modes,
│                         prediction confirmation. The ONLY file the ML side edits.
├── assets/
│   ├── fonts/            Lilita One, Baloo 2, Nunito (.woff2) + their OFL licenses
│   └── images/
│       ├── brand/        peach-mascot.png, speach-wordmark.png, speach-tagline.png
│       │                 + the untouched original files (original-*.png)
│       ├── asl/          asl-a.png … asl-z.png: hand illustrations cut from the team's chart
│       ├── garden/       clouds, bushes, grass, flowers, sparkles, hearts, star
│       ├── ui/           start-button-pixel.png (optional alternate START style)
│       └── reference/    layout references and original source sheets (not loaded by the pages)
├── README.md             this file
├── INTEGRATION.md        how to connect the ML model (for the ML teammate)
└── PROJECT_CONTEXT.md    brand rules, design direction, decisions (for designers / AI assistants)
```

All paths are relative, so the folder can be moved or zipped as-is. The pages load nothing from the internet, because the fonts are bundled.

---

## Editing guide

| I want to change… | Go to |
|---|---|
| Brand colors, fonts, sizes | the variables at the top of `css/style.css` (`:root`) |
| Laptop size, screen shape, letter colors | the variables at the top of `css/translator.css` (`.page--translator`) |
| Positions of hands, clouds, flowers | the inline `--x`, `--y`, `--w` (and `--rot`, `--depth`) on each element in the HTML |
| Mascot messages and error texts | `TEXT` and `CAMERA_ERRORS` in `js/translator.js` |
| ML endpoint, thresholds, mock vs real | `CONFIG` in `js/ai-integration.js` (see INTEGRATION.md) |
| Use the pixel-art START button | add the class `start-btn--pixel` to the START link in `index.html` |

**Brand rules:** use the mascot and wordmark images as they are. Don't redraw, recolor, stretch or flip them, and don't retype the logo in a font. Don't mirror the ASL hand drawings. Details are in PROJECT_CONTEXT.md.

---

## Accessibility and privacy

- All controls are real links and buttons with visible focus rings and keyboard support (Space also activates START and Home).
- New letters, copy results and errors are announced to screen readers. The message, status and mode are always shown as text, never by color alone.
- With **Reduce motion** turned on in the operating system, animations are switched off.
- Camera images are never recorded or saved by the page. Mock mode sends nothing anywhere.

## Credits

Fonts: Lilita One, Baloo 2 and Nunito (SIL Open Font License 1.1). The mascot, wordmark, ASL hand chart and garden sticker art are the SPEACH! team's own assets.
