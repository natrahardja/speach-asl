# SPEACH! ML Integration Guide

For the teammate connecting the trained ASL recognition model to this frontend.

> **Status:** the frontend is **not yet connected to the real model.** It currently runs in **mock (practice) mode**, which is labelled on screen. Nothing here has been tested against the actual trained model. Everything marked **PROPOSAL** below is a suggestion, not an existing backend.

---

## 1. The short version

1. Open **`js/ai-integration.js`**. It is the **only** file that talks to the model.
2. In the `CONFIG` block at the top, set `mode` to `"http"`, `"websocket"` or `"custom"` instead of `"mock"`.
3. Point it at your service (`http.endpoint` or `websocket.url`).
4. Adjust `http.buildRequest()` and `http.parseResponse()` so they match your real request and response.
5. Run the frontend on `http://localhost:8000` (see README.md), allow CORS on your backend, and test.

`index.html`, `translator.html`, `css/` and `js/translator.js` do not need to change.

## 2. How data flows

```
<video> webcam (translator.js starts it)
   │
   ▼
SpeachAI.start(video)                       ai-integration.js
   │  every CONFIG.loop.intervalMs (one request at a time)
   ├─ captureFrame(video)  →  { blob, dataURL, width, height }
   ├─ sendFrame(frame)     →  POST to CONFIG.http.endpoint
   ├─ CONFIG.http.parseResponse(json)  →  { label, confidence }
   ├─ normalize(raw)       →  { label: "A"…"Z" | "0"…"9" | " " | "DELETE" | null, confidence: 0–1 | null }
   └─ handlePrediction(pred)            confirmation engine
          ├─ emits "prediction" → UI: "Seeing" chip, confidence %, hold bar   (translator.js: AI.onPrediction)
          └─ emits "confirm"    → UI: adds the character to the speech bubble (translator.js: AI.onConfirm)
```

| What | Where |
|---|---|
| Where the model connects | `CONFIG` in `js/ai-integration.js` (mode, endpoint, request/response functions) |
| Function that handles every prediction | `handlePrediction(pred)` in `js/ai-integration.js` |
| Public entry for your own predictions | `SpeachAI.pushPrediction({ label, confidence })` |
| Webcam frame capture | `SpeachAI.captureFrame(video)` → Promise of `{ blob, dataURL, width, height }` |
| HTTP call | `sendFrame(frame)` in `js/ai-integration.js` |
| Text shown in the bubble | `AI.onConfirm(...)` in `js/translator.js` (`addChar`, `addSpace`, `deleteLast`) |
| Current letter + confidence on screen | `AI.onPrediction(...)` in `js/translator.js` |

## 3. Choose a mode

Set `CONFIG.mode` in `js/ai-integration.js`:

| Mode | Use when | What you implement |
|---|---|---|
| `"mock"` | UI testing only. **Default.** Shows a yellow "Practice mode" badge, and nothing is sent anywhere. | nothing |
| `"http"` | Python backend (Flask/FastAPI) that takes one image and returns one prediction | `http.endpoint`, `buildRequest`, `parseResponse` |
| `"websocket"` | Streaming server | `websocket.url`, `sendAs`, `parseMessage` |
| `"custom"` | The model runs in the browser (TF.js, ONNX, MediaPipe…) or you want full control | Call `SpeachAI.pushPrediction()` yourself |

**To disable mock mode,** change `mode: "mock"` to your real mode. The yellow badge then disappears automatically, the "practice demo" link is hidden, and the privacy text changes.

For quick tests without editing files:

```
translator.html?mode=http&endpoint=http://localhost:5000/predict
translator.html?mode=websocket&ws=ws://localhost:8765
translator.html?mode=custom
translator.html?confirm=manual
```

## 4. Configure the HTTP endpoint

```js
// js/ai-integration.js → CONFIG
mode: "http",
http: {
  endpoint: "http://localhost:5000/predict",
  method: "POST",
  headers: {},
  timeoutMs: 4000,
  buildRequest: function (frame) { … },   // what to send
  parseResponse: function (data) { … }    // how to read the answer
},
frame: {
  width: 480,          // frames are resized to this width before sending
  mimeType: "image/jpeg",
  quality: 0.8,
  mirror: false,       // true = send the selfie-mirrored image
  includeDataURL: false
},
loop: { intervalMs: 120, retryAfterErrorMs: 1500 }
```

- Requests never overlap. The next frame is sent only after the previous answer arrives, then waits at least `intervalMs`.
- If the server is unreachable, the peach says "I can't reach the sign reader right now." and the page retries every `retryAfterErrorMs`.

### PROPOSAL: example API contract

**This is a suggested contract, not an existing backend.** Change either side to match the real model.

**Request**: `POST /predict`, `multipart/form-data`

| Field | Type | Notes |
|---|---|---|
| `frame` | JPEG file | one webcam frame, 480px wide by default, **not mirrored** |

**Response**: `200 OK`, `application/json`

```json
{ "label": "A", "confidence": 0.93 }
```

**No hand detected:**

```json
{ "label": null, "confidence": 0.0 }
```

- `label`: `"A"`–`"Z"`, `"0"`–`"9"`, or the special classes `"space"`, `"del"`, `"nothing"` (mapped in `CONFIG.labels.map`).
- `confidence`: 0–1. Values over 1 are treated as percentages. If the model has no score, omit it or send `null`.

**JSON alternative.** If your API wants base64 JSON instead of a file:

```js
frame: { includeDataURL: true, … },
http: {
  buildRequest: function (frame) {
    return {
      body: JSON.stringify({ image: frame.dataURL }),   // "data:image/jpeg;base64,…"
      headers: { "Content-Type": "application/json" }
    };
  }
}
```

**Minimal Flask sketch (PROPOSAL, for orientation only):**

```python
# pip install flask flask-cors pillow
from flask import Flask, request, jsonify
from flask_cors import CORS
from PIL import Image

app = Flask(__name__)
CORS(app, origins=["http://localhost:8000", "http://127.0.0.1:8000"])

@app.post("/predict")
def predict():
    image = Image.open(request.files["frame"].stream).convert("RGB")
    label, confidence = your_model_predict(image)   # ← your existing model code
    return jsonify({"label": label, "confidence": float(confidence)})

if __name__ == "__main__":
    app.run(port=5000)
```

## 5. Updating the character and confidence values

All answers pass through `normalize(raw)`, which produces:

```js
{ label: "A" | "0" | " " | "DELETE" | null, confidence: 0.93 | null, source: "http", raw: {…} }
```

- **Different field names?** Edit `CONFIG.http.parseResponse` so it returns `{ label, confidence }`. The default already accepts `label`, `prediction`, `character`, `letter` or `class`, and `confidence`, `score`, `probability` or `prob`.
- **Different class names?** Edit `CONFIG.labels.map`, for example `{ "SPACE": " ", "backspace": "DELETE", "blank": null }`. Keys are case-insensitive.
- **Allowed characters:** `CONFIG.labels.allowed` (default `/^[A-Z0-9]$/`). Anything unknown is ignored.
- **Your own code (custom mode)** sends predictions with:

```js
SpeachAI.pushPrediction({ label: "B", confidence: 0.88 });   // one call per processed frame
SpeachAI.pushPrediction({ label: null });                     // no hand in this frame
```

The UI then updates the "Seeing" chip (letter, %, hold bar) and adds confirmed letters to the bubble. Nothing else is needed.

## 6. Prediction confirmation settings

A held sign should be added **once**, not on every frame. Tune these in `CONFIG.confirmation`:

| Setting | Default | Meaning |
|---|---|---|
| `auto` | `true` | `false` = letters are only added with the **Add** button |
| `minConfidence` | `0.75` | below this, a frame counts as "not sure" |
| `stableFrames` | `6` | the same label this many frames in a row is confirmed |
| `releaseFrames` | `4` | after a confirmation, this many frames of no hand or a different sign are needed before the **same** letter can be added again |
| `cooldownMs` | `350` | minimum time between two confirmations |

These defaults are starting points, **not measured values**. Tune them with the real model and frame rate: at about 8 frames per second, `stableFrames: 6` means holding the sign for about 0.75 s.

**Repeated letters** (the LL in HELLO) can be entered two ways:

1. Sign L, lower your hand briefly (the release), then sign L again.
2. Press **Add "L"** while L is recognized. `SpeachAI.confirmCurrent()` always adds the current letter.

## 7. Accessing webcam frames

```js
const video = document.getElementById("camera-video");      // the live <video>
const frame = await SpeachAI.captureFrame(video);            // { blob, dataURL, width, height } or null
```

- The camera is started by `js/translator.js` with `getUserMedia` (720p ideal, front camera).
- The on-screen preview is mirrored with CSS only. Captured frames are **not mirrored** unless `CONFIG.frame.mirror = true`. Match whatever your model was trained on, because left and right hands matter in ASL.
- Frames live in one reusable canvas and are never stored, uploaded elsewhere or saved by the page.

## 8. Avoiding CORS and camera permission problems

**Camera**

- Browsers only allow webcams on **`http://localhost`**, **`http://127.0.0.1`** or **`https://`** pages. Serve the folder with `python -m http.server 8000` instead of opening the file directly.
- When the browser asks, click **Allow**. If you blocked it earlier, reset it from the camera icon in the address bar.
- Only one app can usually use the camera at a time. If you see "The camera is busy", close Zoom, Teams or other tabs.
- The page shows a friendly panel for each of these cases. The wording is in `CAMERA_ERRORS` in `js/translator.js`.

**CORS**

- If the frontend runs on `localhost:8000` and the API on `localhost:5000`, those are different origins, so the backend must send CORS headers. For Flask use `flask-cors`, as in the sketch above. For FastAPI use `CORSMiddleware` with `allow_origins=["http://localhost:8000"]`.
- The alternative is to serve the frontend files **from the same Python server** as the API. Then there is no CORS at all, and you can use a relative endpoint such as `endpoint: "/predict"`.
- An HTTPS page cannot call an `http://` API (mixed content). Use the same scheme for both.

## 9. Parts you will probably need to change

| Likely change | File and place |
|---|---|
| Mode (`"mock"` → real) | `js/ai-integration.js` → `CONFIG.mode` |
| Endpoint URL or WebSocket URL | `CONFIG.http.endpoint` / `CONFIG.websocket.url` |
| Request format (file field name, JSON, extra fields) | `CONFIG.http.buildRequest` |
| Response format (field names, nested JSON, top-k lists) | `CONFIG.http.parseResponse` |
| Class names for space, delete and no hand | `CONFIG.labels.map` |
| Frame size, mirroring, JPEG quality | `CONFIG.frame` |
| Request rate | `CONFIG.loop.intervalMs` |
| Confirmation thresholds | `CONFIG.confirmation` |
| Privacy sentence (what the server does with frames) | `privacyNote()` in `js/ai-integration.js` |
| Unsupported characters (e.g. motion letters J and Z) | `CONFIG.labels.allowed`, and the scope note in PROJECT_CONTEXT.md |

You should **not** need to change the camera code, the speech bubble, or any HTML or CSS.

## 10. Before saying "integrated"

- [ ] `CONFIG.mode` is no longer `"mock"`, and the yellow practice badge is gone.
- [ ] Real predictions appear in the "Seeing" chip with real confidence values.
- [ ] Holding a sign adds it once, and HELLO (with the double L) can be spelled.
- [ ] The behavior when the server stops (the peach says it can't reach the reader) is acceptable.
- [ ] The privacy note matches what the backend actually does.
- [ ] Settings are tuned on the real model. Don't quote accuracy numbers that weren't measured.
