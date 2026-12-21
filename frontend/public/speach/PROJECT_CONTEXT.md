# SPEACH! Project Context

*Beyond Words. Within Reach.*

Read this first if you are an AI coding assistant (Cursor, Codex, Claude…) or a new teammate picking up the SPEACH! frontend.

---

## 1. What SPEACH! is

- **SPEACH!** (Speak + Peach) is a university Artificial Intelligence project.
- It is a website that recognizes **American Sign Language (ASL) fingerspelling** through a webcam and turns the recognized characters into readable text in real time.
- **Scope:** the alphabet **A–Z** and numbers **0–9**, limited to what the team's trained model supports. It is **not** a full sign-language conversation translator, so never word the UI as if it were.
- **Context of use:** accessible, inclusive communication, especially in public-service settings.
- **Team split:** one member owns the **machine-learning system** (already exists, separate codebase). This repository is the **frontend only**. Do **not** create, train or fake a model here.

## 2. Pages

| File | Page | Status |
|---|---|---|
| `index.html` | Welcome / Start: wordmark, tagline, big peach mascot, START button, ASL hand stickers, garden scene | Built |
| `translator.html` | Recognition: cartoon laptop with the live webcam, peach mascot, speech-bubble message, text controls | Built (mock mode until the backend is connected) |

There is no navigation menu, login, dashboard or long text. START goes to `translator.html`, and Home goes back to `index.html`.

## 3. File structure

```
speach/
├── index.html                 Page 1 (welcome)
├── translator.html            Page 2 (recognition)
├── css/
│   ├── style.css              Shared: fonts, design tokens, scene (sky, clouds, hills), page 1, transitions
│   └── translator.css         Page 2 only (laptop, camera screen, bubble, controls)
├── js/
│   ├── main.js                Shared: peach page-wipe transition, START/Home links, pointer parallax
│   ├── ai-integration.js      THE ONLY FILE THAT TALKS TO THE ML SYSTEM (window.SpeachAI)
│   └── translator.js          Page 2 UI: camera, message, buttons, mascot reactions
├── assets/
│   ├── fonts/                 Lilita One, Baloo 2, Nunito (self-hosted woff2 + OFL licenses)
│   └── images/
│       ├── brand/             peach-mascot.png, speach-wordmark.png, speach-tagline.png (+ untouched originals)
│       ├── asl/               asl-a.png … asl-z.png (cut from the team's hand chart)
│       ├── garden/            clouds, bushes, grass, flowers, sparkles (cut from the team's sticker sheet)
│       ├── ui/                start-button-pixel.png (optional alternate START style)
│       └── reference/         page layout references and original source sheets (not used by pages)
├── PROJECT_CONTEXT.md         this file
├── README.md                  how to run, what each file does
└── INTEGRATION.md             how to connect the ML model
```

No build step, no frameworks: plain **HTML5, CSS3 and vanilla JavaScript**, with relative paths only.

## 4. Brand rules (strict)

- **Mascot:** a pink peach on two green leaves, with little arms and a small "…" speech bubble (`assets/images/brand/peach-mascot.png`).
  - Never redraw, recolor, distort, flip or replace it.
  - Animate it only by **moving or scaling uniformly** (floating, hopping, gentle breathing up to about 1.5%). Never stretch it or change its face.
  - It is the **only character**. Add no animals (no bears, rabbits, mice or cats) and no other mascots.
- **Logo:** use the provided wordmark image. **Never retype "SPEACH!" in a font.** The tagline image is used on page 1. On page 2 the wordmark appears alone and smaller. `original-full-logo.png` (mascot + wordmark) is kept for reference only, because using it next to the big mascot would show the peach twice.
- **ASL hands:** only the team's illustrations. Never mirror or distort them, because mirroring changes the meaning. Slight tilt (±10°) is fine. Before using a hand as *instructional* content, check it for ASL accuracy (the K drawing in the chart looks like V with the thumb; it is not used decoratively).
- The visual references (Korean/Japanese educational apps) set the **mood only**. Don't copy any existing app, character or brand.

## 5. Visual direction

**Mood:** a sunny afternoon in a peach orchard, where the peach is happy to chat with you. Warm, joyful, wholesome, playful and human-centered, like the opening screen of a gentle illustrated game.

**Avoid:** neon, strong gradients, dark futuristic "AI" styling, glassmorphism, corporate dashboards, stock emoji and clutter.

### Colors (CSS variables in `css/style.css`)

| Variable | Hex | Use |
|---|---|---|
| `--color-peach` | #F8B4B8 | primary soft pink |
| `--color-strawberry` | #FF9299 | accents, focus rings |
| `--color-cream` | #FFFBF0 | page background (dominant) |
| `--color-leaf` | #568537 | deep green |
| `--color-meadow` | #B9DF8A | hills, "Add" button |
| `--color-sky` | #D8F3FA | accent only |
| `--color-butter` | #FFDA79 | accent only (sparkles, practice badge) |
| `--color-cocoa` | #863C35 | **all important text and outlines** (7.6:1 on cream) |

Peach, cream and green dominate. Blue and yellow are small accents. The page 2 laptop uses a soft baby-blue frame (from the page 2 reference), set as tokens in `css/translator.css`.

**Contrast notes:** don't put white text on strawberry (2.1:1) or on leaf green for small text. Letters in the speech bubble use five **deeper** tones (`--tone-0…4`) that keep the pastel hues but reach 4.5:1 or better on white.

### Typography (self-hosted)

- **Lilita One** (`--font-display`): detected letters and the big message.
- **Baloo 2** (`--font-heading`): buttons, headings, bubble titles.
- **Nunito** (`--font-body`): instructions, status messages, notes.

### Shape and motion language

- Everything is rounded, with chunky **cocoa outlines** (3–4px) and **solid offset "toy" shadows** (no blur). Buttons visibly press down.
- The background is a shared world: cream sky with a peach glow, drifting clouds, twinkling sparkles, three layered SVG hills, bushes, grass, flowers and daisies, plus a 7% paper-grain overlay.
- Motion is bouncy but calm (`--ease-pop`). Everything respects `prefers-reduced-motion`.
- Page changes use a peach circle "wipe" (`js/main.js`). Any `<a data-transition>` gets it.

### Where to tweak things

- **Brand colors, fonts and sizes:** the tokens at the top of `css/style.css` (`--logo-w`, `--mascot-h`, `--meadow-h`…).
- **Page 2 sizes:** the tokens at the top of `css/translator.css` (`--laptop-w`, `--screen-ratio`, `--buddy-w`…).
- **Positions of decorations:** inline CSS variables on each element in the HTML (`--x`, `--y`, `--w`, `--rot`, `--depth`, `--delay`, `--b`).
- **Friendly wording on page 2:** the `TEXT` and `CAMERA_ERRORS` objects in `js/translator.js`.

## 6. Page 2 behaviour

- The camera starts only when the user presses **Start camera** (`getUserMedia`). **Stop camera** stops every track, and tracks are also stopped on `pagehide`.
- There are friendly error panels for: insecure page (needs **localhost or HTTPS**), unsupported browser, permission denied, no camera, and camera busy.
- The preview is mirrored like a selfie (`CONFIG.camera.mirrorPreview`). Captured frames are **not** mirrored unless `CONFIG.frame.mirror = true`; the ML teammate decides which one the model expects.
- A hand guide (corner brackets) sits in the middle of the screen. Badges stay at the edges so the hand area is never covered.
- The **Seeing** chip shows the current prediction, its confidence and a "hold steady" progress bar. The guide turns green once a letter is confirmed.
- The **speech bubble** accumulates confirmed characters (H → HE → HEL → HELL → HELLO), each with a pop-in. It also has **Add "X"** (manual confirm), **Space**, **Delete**, **Clear** and **Copy**, and a placeholder that reads "Your signs will appear here!".
- The **peach** floats while idle, hops and throws sparkles on each confirmed letter, and shows status messages such as "Ready when you are!", "Show your hand to the camera!", "Hold it steady…" and "One sign at a time!".
- **Accessibility:** a real `<a>` and `<button>` everywhere, visible focus rings, 44px touch targets, an `aria-live` announcer for new letters and errors, and information is never carried by color alone.
- **Privacy:** no frames are stored. The privacy sentence comes from `SpeachAI.privacyNote()` and changes with the mode. **Confirm the server's data handling with the ML teammate** and update that text.

## 7. ML integration contract (to be confirmed)

Full step-by-step guide: **INTEGRATION.md**.

**The backend contract has not been provided yet.** Nothing here assumes a model architecture. All of the following is configurable in `CONFIG` at the top of `js/ai-integration.js`:

| Setting | Default (placeholder) |
|---|---|
| `mode` | `"mock"` (practice mode, clearly labelled on screen) |
| `http.endpoint` | `http://localhost:5000/predict` |
| `http.buildRequest(frame)` | multipart form, field `frame` = JPEG |
| `http.parseResponse(json)` | accepts `{label, confidence}` or `{prediction, score}` and similar |
| `websocket.url` / `sendAs` | `ws://localhost:8765` / binary JPEG |
| `frame.width / quality / mirror` | 480px / 0.8 / false |
| `loop.intervalMs` | 120 ms; one request at a time, never overlapping |
| `labels.map` | `space` → space, `del` → delete, `nothing` → no hand |
| `confirmation` | `minConfidence 0.75`, `stableFrames 6`, `releaseFrames 4`, `cooldownMs 350`, `auto: true` |

**Confirmation logic:** a label is added once it has been seen `stableFrames` times in a row above `minConfidence`. It then **locks**, so the same label is not added again until the hand drops or changes for `releaseFrames` frames. Repeated letters (the LL in HELLO) work by lowering the hand briefly, or by pressing **Add**.

**Modes:** `mock`, `http`, `websocket`, and `custom` (your own code calls `SpeachAI.pushPrediction({label, confidence})`, for example a model running in the browser).

**Never** present mock output as real recognition, and never invent accuracy numbers.

## 8. Open questions for the team

1. What does the recognizer expose: HTTP, WebSocket or an in-browser model? Give its exact request and response format.
2. Does the model expect mirrored or raw frames, and at what size?
3. Does it return a confidence score? What are its class names for space, delete and no hand?
4. Are the motion letters **J** and **Z** supported by the model (they need movement)?
5. What does the server do with frames (needed for the privacy note)?
