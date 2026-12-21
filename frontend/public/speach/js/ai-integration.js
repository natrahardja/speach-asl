/* =====================================================================
   SPEACH! · ai-integration.js
   ---------------------------------------------------------------------
   The ONLY file that talks to the hand-recognition system.
   The page (js/translator.js) never knows how predictions are made;
   it just listens to events from window.SpeachAI.

   This file does NOT contain a machine-learning model. It provides:
     1. captureFrame()     grab one frame from the <video> (if needed)
     2. sendFrame()        send it to the recognition service
     3. normalize()        turn the service's answer into {label, confidence}
     4. onPrediction()     "what the model sees right now" (UI updates)
     5. onConfirm()        a character that should be added to the message
   plus a confirmation engine so a held sign is added ONCE, not every frame.

   >>> FOR THE ML TEAMMATE <<<
   The backend contract is not decided yet, so everything that depends on
   it lives in CONFIG below: endpoint, request body, response parsing,
   thresholds. Pick a mode:

     "mock"       Simulated predictions for UI testing. Clearly labelled on
                  screen as practice mode. Never uses the camera image.
     "http"       POST one frame at a time to CONFIG.http.endpoint
                  (e.g. a Flask/FastAPI server on localhost).
     "websocket"  Stream frames to CONFIG.websocket.url and receive
                  predictions as messages.
     "custom"     Your own code (e.g. a model running in the browser)
                  calls SpeachAI.pushPrediction({ label, confidence }).

   Quick overrides for testing, without editing this file:
     translator.html?mode=http&endpoint=http://localhost:5000/predict
     translator.html?mode=websocket&ws=ws://localhost:8765
     translator.html?confirm=manual

   Camera frames are kept in memory only long enough to be sent and are
   never written to disk or storage by this page.
   ===================================================================== */
(function (global) {
  "use strict";

  /* ===================================================================
     CONFIG: edit this block to connect the real recognizer
     =================================================================== */
  var CONFIG = {
    /** "mock" | "http" | "websocket" | "custom" */
    mode: "http",

    /* ---------- HTTP (one request per frame) ---------- */
    http: {
      endpoint: window.location.port === "5173" ? "http://127.0.0.1:8000/api/frame" : "/api/frame",
      method: "POST",
      headers: {},                                   // e.g. { "Authorization": "Bearer …" }
      timeoutMs: 4000,

      /**
       * Build the request body from a captured frame.
       * frame = { blob, dataURL, width, height }
       * This backend accepts the JPEG blob as the raw request body.
       * Return { body, headers } (headers optional).
       */
      buildRequest: function (frame) {
        return {
          body: frame.blob,
          headers: { "Content-Type": "image/jpeg" } };

        /* JSON + base64 alternative:
        return {
          body: JSON.stringify({ image: frame.dataURL }),
          headers: { "Content-Type": "application/json" }
        };
        (also set CONFIG.frame.includeDataURL = true) */
      },

      /**
       * Turn the server's JSON into { label, confidence }.
       * PLACEHOLDER: adjust to the real response. This default accepts
       * a few common shapes, e.g. { "label": "A", "confidence": 0.93 }
       * or { "prediction": "A", "score": 0.93 }.
       * Return { label: null } when no hand is detected.
       */
      parseResponse: function (data) {
        if (!data) return { label: null, confidence: 0 };
        var label = firstDefined(data.label, data.prediction, data.character, data.letter, data["class"]);
        var confidence = firstDefined(data.confidence, data.score, data.probability, data.prob);
        return { label: label, confidence: confidence };
      }
    },

    /* ---------- WebSocket (streaming) ---------- */
    websocket: {
      url: "ws://localhost:8765",                    // PLACEHOLDER
      /** "blob" sends binary JPEG, "dataurl" sends a base64 string, "json" sends {image: dataURL} */
      sendAs: "blob",
      /** Turn one incoming message into { label, confidence }. */
      parseMessage: function (eventData) {
        try {
          var data = typeof eventData === "string" ? JSON.parse(eventData) : eventData;
          return CONFIG.http.parseResponse(data);
        } catch (e) {
          return { label: null, confidence: 0 };
        }
      }
    },

    /* ---------- Frame capture ---------- */
    frame: {
      width: 480,                 // frames are scaled down to this width before sending
      mimeType: "image/jpeg",
      quality: 0.8,
      mirror: false,              // true = send the mirrored (selfie) image instead of the raw camera image
      includeDataURL: false       // also build a base64 dataURL (only if your API needs it)
    },

    /* ---------- Request pacing ---------- */
    loop: {
      intervalMs: 120,            // minimum time between frames (≈8 per second)
      retryAfterErrorMs: 1500
    },

    /* ---------- Labels ---------- */
    labels: {
      /** Characters the UI accepts after mapping. */
      allowed: /^[A-Z0-9]$/,
      /**
       * Map special model labels to actions (case-insensitive keys).
       * " " adds a space, "DELETE" removes the last character, null = no hand.
       * Adjust to your model's class names.
       */
      map: {
        "space": " ",
        "del": "DELETE",
        "delete": "DELETE",
        "nothing": null,
        "none": null,
        "": null
      }
    },

    /* ---------- Confirmation (stops one sign being added every frame) ---------- */
    confirmation: {
      auto: true,                 // false = only the "Add" button adds letters
      minConfidence: 0.75,        // predictions below this count as "not sure"
      stableFrames: 6,            // same label this many frames in a row → confirm
      releaseFrames: 4,           // frames of no hand / other sign before the SAME letter can be added again
      cooldownMs: 350             // minimum gap between two confirmations
    },

    /* ---------- Mock / practice mode ---------- */
    mock: {
      words: ["HELLO", "HI 2026"],
      frameMs: 110,
      holdFrames: 10,
      gapFrames: 7,
      minConfidence: 0.82,
      maxConfidence: 0.97
    },

    /* ---------- Camera preview ---------- */
    camera: {
      mirrorPreview: true,        // selfie-style preview on screen (does not affect captured frames)
      constraints: {
        audio: false,
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      }
    }
  };

  /* ===================================================================
     URL overrides (handy while testing; safe to remove)
     =================================================================== */
  (function applyUrlOverrides() {
    try {
      var q = new URLSearchParams(global.location.search);
      var mode = q.get("mode");
      if (mode && /^(mock|http|websocket|custom)$/.test(mode)) CONFIG.mode = mode;
      if (q.get("endpoint")) CONFIG.http.endpoint = q.get("endpoint");
      if (q.get("ws")) CONFIG.websocket.url = q.get("ws");
      if (q.get("confirm") === "manual") CONFIG.confirmation.auto = false;
    } catch (e) { /* old browser: ignore */ }
  })();


  /* ===================================================================
     Small helpers
     =================================================================== */
  function firstDefined() {
    for (var i = 0; i < arguments.length; i++) {
      if (arguments[i] !== undefined && arguments[i] !== null) return arguments[i];
    }
    return undefined;
  }

  function isPlainObject(v) {
    return v && typeof v === "object" && !Array.isArray(v) && !(v instanceof RegExp);
  }

  function deepMerge(target, source) {
    Object.keys(source || {}).forEach(function (key) {
      if (isPlainObject(source[key]) && isPlainObject(target[key])) {
        deepMerge(target[key], source[key]);
      } else {
        target[key] = source[key];
      }
    });
    return target;
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  /* Tiny event emitter */
  var listeners = { prediction: [], confirm: [], status: [] };
  function on(type, fn) {
    listeners[type].push(fn);
    return function off() {
      listeners[type] = listeners[type].filter(function (f) { return f !== fn; });
    };
  }
  function emit(type, a, b) {
    listeners[type].forEach(function (fn) {
      try { fn(a, b); } catch (e) { console.error("[SpeachAI] listener error", e); }
    });
  }


  /* ===================================================================
     1. FRAME CAPTURE
     Draws the current video frame onto an off-screen canvas.
     The canvas is reused; frames are not stored anywhere.
     =================================================================== */
  var canvas = null;
  var ctx = null;

  function captureFrame(video) {
    if (!video || !video.videoWidth) return Promise.resolve(null);

    var cfg = CONFIG.frame;
    var scale = Math.min(1, cfg.width / video.videoWidth);
    var w = Math.round(video.videoWidth * scale);
    var h = Math.round(video.videoHeight * scale);

    if (!canvas) {
      canvas = document.createElement("canvas");
      ctx = canvas.getContext("2d", { willReadFrequently: false });
    }
    canvas.width = w;
    canvas.height = h;

    ctx.save();
    if (cfg.mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();

    var dataURL = cfg.includeDataURL ? canvas.toDataURL(cfg.mimeType, cfg.quality) : null;

    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) {
        resolve(blob ? { blob: blob, dataURL: dataURL, width: w, height: h } : null);
      }, cfg.mimeType, cfg.quality);
    });
  }


  /* ===================================================================
     2. SEND FRAME (HTTP)
     Returns the raw prediction as parsed by CONFIG.http.parseResponse.
     =================================================================== */
  function sendFrame(frame) {
    var cfg = CONFIG.http;
    var req = cfg.buildRequest(frame) || {};
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, cfg.timeoutMs) : null;

    return fetch(cfg.endpoint, {
      method: cfg.method,
      headers: Object.assign({}, cfg.headers, req.headers || {}),
      body: req.body,
      signal: controller ? controller.signal : undefined
    })
      .then(function (res) {
        if (!res.ok) throw new Error("Recognition service answered " + res.status);
        return res.json();
      })
      .then(function (data) { return cfg.parseResponse(data); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }


  /* ===================================================================
     3. NORMALIZE
     Any raw answer → { label, confidence, source }
       label: "A"–"Z", "0"–"9", " " (space), "DELETE", or null (no hand)
       confidence: 0…1, or null if the model does not give one
     =================================================================== */
  function normalize(raw, source) {
    raw = raw || {};
    var label = raw.label;
    var confidence = raw.confidence;

    if (typeof confidence === "string") confidence = parseFloat(confidence);
    if (typeof confidence === "number" && confidence > 1) confidence = confidence / 100; // 0–100 → 0–1
    if (typeof confidence !== "number" || isNaN(confidence)) confidence = null;

    if (label !== null && label !== undefined) {
      label = String(label).trim();
      var key = label.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(CONFIG.labels.map, key)) {
        label = CONFIG.labels.map[key];
      } else {
        label = label.toUpperCase();
        if (!CONFIG.labels.allowed.test(label)) label = null;   // unknown class → ignore
      }
    } else {
      label = null;
    }

    return { label: label, confidence: confidence, source: source || CONFIG.mode, raw: raw };
  }


  /* ===================================================================
     4 + 5. CONFIRMATION ENGINE
     A label is confirmed when it is seen `stableFrames` times in a row
     with confidence ≥ minConfidence. After that it is "locked": the same
     label will not be added again until the hand is lowered / changes
     for `releaseFrames` frames. The "Add" button (confirmCurrent) can
     always add the current letter, e.g. for the double L in HELLO.
     =================================================================== */
  var engine = {
    candidate: null,     // label currently being held
    streak: 0,           // how many frames in a row
    locked: null,        // last confirmed label, waiting for release
    releaseCount: 0,
    lastConfirmAt: 0,
    current: null        // latest normalized prediction
  };

  function resetConfirmation() {
    engine.candidate = null;
    engine.streak = 0;
    engine.locked = null;
    engine.releaseCount = 0;
    engine.current = null;
  }

  function confirmLabel(label, how) {
    engine.locked = label;
    engine.releaseCount = 0;
    engine.lastConfirmAt = Date.now();
    emit("confirm", label, {
      how: how,                                     // "auto" | "manual"
      confidence: engine.current ? engine.current.confidence : null,
      simulated: isSimulated()
    });
  }

  function handlePrediction(pred) {
    var c = CONFIG.confirmation;
    engine.current = pred;

    var sure = pred.label !== null &&
      (pred.confidence === null || pred.confidence >= c.minConfidence);

    if (!sure) {
      engine.candidate = null;
      engine.streak = 0;
    } else if (pred.label === engine.candidate) {
      engine.streak++;
    } else {
      engine.candidate = pred.label;
      engine.streak = 1;
    }

    // Release the lock after enough frames of something else / no hand
    if (engine.locked !== null) {
      if (!sure || pred.label !== engine.locked) engine.releaseCount++;
      else engine.releaseCount = 0;
      if (engine.releaseCount >= c.releaseFrames) {
        engine.locked = null;
        engine.releaseCount = 0;
      }
    }

    var progress = engine.candidate ? Math.min(1, engine.streak / c.stableFrames) : 0;
    var isLockedOnCandidate = engine.locked !== null && engine.locked === engine.candidate;

    emit("prediction", pred, {
      candidate: engine.candidate,
      progress: isLockedOnCandidate ? 1 : progress,
      locked: isLockedOnCandidate,
      sure: sure,
      simulated: isSimulated()
    });

    if (c.auto && sure && engine.locked === null &&
        engine.streak >= c.stableFrames &&
        Date.now() - engine.lastConfirmAt >= c.cooldownMs) {
      confirmLabel(engine.candidate, "auto");
    }
  }

  /** Manually add whatever is currently recognized (the "Add" button). */
  function confirmCurrent() {
    var p = engine.current;
    if (!p || p.label === null) return null;
    if (p.confidence !== null && p.confidence < CONFIG.confirmation.minConfidence) return null;
    confirmLabel(p.label, "manual");
    return p.label;
  }

  /** Entry point for "custom" mode (or for testing from the console). */
  function pushPrediction(raw) {
    handlePrediction(normalize(raw, CONFIG.mode === "custom" ? "custom" : "manual-test"));
  }


  /* ===================================================================
     RUNNERS
     =================================================================== */
  var running = false;
  var runToken = 0;          // invalidates old loops after stop()/start()
  var videoEl = null;
  var socket = null;
  var mockTimer = null;

  function isSimulated() { return CONFIG.mode === "mock"; }

  /* ----- HTTP loop: one request at a time, never overlapping ----- */
  function runHttp(token) {
    emit("status", "connecting", { mode: "http", endpoint: CONFIG.http.endpoint });
    var hadError = false;

    (function loop() {
      if (!running || token !== runToken) return;
      var started = Date.now();

      captureFrame(videoEl)
        .then(function (frame) {
          if (!frame) return null;              // video not ready yet
          return sendFrame(frame);
        })
        .then(function (raw) {
          if (!running || token !== runToken) return;
          if (raw) {
            if (hadError) { hadError = false; }
            emit("status", "live", { mode: "http" });
            handlePrediction(normalize(raw, "http"));
          }
          return wait(Math.max(0, CONFIG.loop.intervalMs - (Date.now() - started)));
        })
        .catch(function (err) {
          hadError = true;
          emit("status", "service-error", { mode: "http", error: err });
          return wait(CONFIG.loop.retryAfterErrorMs);
        })
        .then(loop);
    })();
  }

  /* ----- WebSocket: send a frame, wait for the answer, repeat ----- */
  function runWebSocket(token) {
    emit("status", "connecting", { mode: "websocket", url: CONFIG.websocket.url });
    var awaiting = false;

    try {
      socket = new WebSocket(CONFIG.websocket.url);
      socket.binaryType = "arraybuffer";
    } catch (err) {
      emit("status", "service-error", { mode: "websocket", error: err });
      return;
    }

    function sendNext() {
      if (!running || token !== runToken || !socket || socket.readyState !== 1 || awaiting) return;
      captureFrame(videoEl).then(function (frame) {
        if (!frame || !socket || socket.readyState !== 1) { setTimeout(sendNext, CONFIG.loop.intervalMs); return; }
        awaiting = true;
        var how = CONFIG.websocket.sendAs;
        if (how === "blob") socket.send(frame.blob);
        else {
          var url = frame.dataURL || canvas.toDataURL(CONFIG.frame.mimeType, CONFIG.frame.quality);
          socket.send(how === "json" ? JSON.stringify({ image: url }) : url);
        }
      });
    }

    socket.onopen = function () { emit("status", "live", { mode: "websocket" }); sendNext(); };
    socket.onmessage = function (event) {
      awaiting = false;
      handlePrediction(normalize(CONFIG.websocket.parseMessage(event.data), "websocket"));
      setTimeout(sendNext, CONFIG.loop.intervalMs);
    };
    socket.onerror = function (err) { emit("status", "service-error", { mode: "websocket", error: err }); };
    socket.onclose = function () {
      socket = null;
      if (running && token === runToken) {
        emit("status", "service-error", { mode: "websocket", error: new Error("Connection closed") });
        setTimeout(function () { if (running && token === runToken) runWebSocket(token); }, CONFIG.loop.retryAfterErrorMs);
      }
    };
  }

  /* ----- Mock: scripted, clearly simulated predictions ----- */
  function buildMockScript() {
    var m = CONFIG.mock;
    var frames = [];
    function hold(label) {
      for (var i = 0; i < m.holdFrames; i++) {
        var ramp = i < 2 ? 0.6 + i * 0.1 : 1;     // first frames are less sure
        var conf = (m.minConfidence + Math.random() * (m.maxConfidence - m.minConfidence)) * ramp;
        frames.push({ label: label, confidence: Math.round(conf * 100) / 100 });
      }
    }
    function gap(n) {
      for (var i = 0; i < n; i++) frames.push({ label: "nothing", confidence: 0 });
    }
    m.words.forEach(function (word) {
      word.split("").forEach(function (ch) {
        hold(ch === " " ? "space" : ch);
        gap(m.gapFrames);
      });
      hold("space");
      gap(m.gapFrames * 3);
    });
    return frames;
  }

  function runMock(token) {
    emit("status", "live", { mode: "mock" });
    var script = buildMockScript();
    var i = 0;
    (function tick() {
      if (!running || token !== runToken) return;
      handlePrediction(normalize(script[i], "mock"));
      i = (i + 1) % script.length;
      mockTimer = setTimeout(tick, CONFIG.mock.frameMs);
    })();
  }


  /* ===================================================================
     PUBLIC CONTROL
     =================================================================== */
  /**
   * Start recognition.
   * @param {HTMLVideoElement|null} video  the live camera element (null is OK in mock/custom mode)
   */
  function start(video) {
    stop();
    videoEl = video || null;
    running = true;
    runToken++;
    resetConfirmation();

    switch (CONFIG.mode) {
      case "mock":      runMock(runToken); break;
      case "http":      runHttp(runToken); break;
      case "websocket": runWebSocket(runToken); break;
      case "custom":    emit("status", "live", { mode: "custom" }); break;
      default:          emit("status", "service-error", { error: new Error("Unknown mode " + CONFIG.mode) });
    }
  }

  function stop() {
    if (!running) return;
    running = false;
    runToken++;
    if (mockTimer) { clearTimeout(mockTimer); mockTimer = null; }
    if (socket) { try { socket.onclose = null; socket.close(); } catch (e) { /* ignore */ } socket = null; }
    resetConfirmation();
    emit("status", "stopped", { mode: CONFIG.mode });
  }

  /** Merge settings at runtime, e.g. SpeachAI.configure({ mode: "http" }) */
  function configure(partial) {
    deepMerge(CONFIG, partial || {});
    return CONFIG;
  }

  /** Short privacy sentence for the current mode (shown under the page). */
  function privacyNote() {
    switch (CONFIG.mode) {
      case "mock":
        return "Practice mode: letters are simulated and no camera images leave your device. Nothing is recorded or saved.";
      case "http":
      case "websocket":
        // TODO(ML teammate): confirm what the server does with frames and update this sentence.
        return "Camera frames are sent to the SPEACH recognizer only to read your sign. This page never records or saves them.";
      case "custom":
        return "Your camera picture is processed in this browser and is never recorded or saved.";
      default:
        return "Your camera picture is never recorded or saved.";
    }
  }

  global.SpeachAI = {
    CONFIG: CONFIG,
    configure: configure,
    start: start,
    stop: stop,
    isRunning: function () { return running; },
    isSimulated: isSimulated,
    getMode: function () { return CONFIG.mode; },
    privacyNote: privacyNote,

    // integration building blocks
    captureFrame: captureFrame,
    sendFrame: sendFrame,
    normalize: normalize,
    pushPrediction: pushPrediction,
    confirmCurrent: confirmCurrent,
    resetConfirmation: resetConfirmation,

    // events (each returns an "off" function)
    onPrediction: function (fn) { return on("prediction", fn); },
    onConfirm:    function (fn) { return on("confirm", fn); },
    onStatus:     function (fn) { return on("status", fn); }
  };
})(window);
