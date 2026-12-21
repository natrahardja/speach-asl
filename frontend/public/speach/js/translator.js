/* =====================================================================
   SPEACH! · translator.js
   Page UI for translator.html:

   1. Camera: start / stop with getUserMedia, friendly errors
   2. Recognition events from js/ai-integration.js (window.SpeachAI)
   3. Speech bubble message: add, space, delete, clear, copy
   4. Peach buddy: status messages, happy hop, sparkles

   This file never decides WHAT the sign is. It only shows what
   SpeachAI reports, so the ML side can change without touching this.
   ===================================================================== */
(function () {
  "use strict";

  var AI = window.SpeachAI;
  if (!AI) {
    console.error("[SPEACH] js/ai-integration.js must be loaded before js/translator.js");
    return;
  }

  /* -------------------------------------------------------------------
     Elements
     ------------------------------------------------------------------- */
  var $ = function (id) { return document.getElementById(id); };

  var laptop        = document.querySelector(".laptop");
  var screen        = $("screen");
  var video         = $("camera-video");
  var panelTitle    = $("camera-panel-title");
  var panelText     = $("camera-panel-text");
  var btnStart      = $("camera-start");
  var btnStop       = $("camera-stop");
  var btnDemo       = $("demo-start");
  var modeBadge     = $("mode-badge");
  var modeBadgeText = $("mode-badge-text");

  var predBox       = $("prediction");
  var predChar      = $("prediction-char");
  var predConf      = $("prediction-confidence");
  var predHold      = $("prediction-hold");

  var buddy         = $("buddy");
  var buddyStatus   = $("buddy-status");
  var sparkleLayer  = $("buddy-sparkles");

  var messageEl     = $("message");
  var placeholder   = $("message-placeholder");
  var countEl       = $("bubble-count");
  var btnConfirm    = $("btn-confirm");
  var btnConfirmChr = $("btn-confirm-char");
  var btnSpace      = $("btn-space");
  var btnDelete     = $("btn-delete");
  var btnClear      = $("btn-clear");
  var btnCopy       = $("btn-copy");
  var btnCopyLabel  = $("btn-copy-label");

  var privacyText   = $("privacy-note-text");
  var announcer     = $("sr-announcer");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* -------------------------------------------------------------------
     Friendly copy (edit wording here)
     ------------------------------------------------------------------- */
  var TEXT = {
    ready:      "Ready when you are!",
    starting:   "Waking up the camera…",
    showHand:   "Show your hand to the camera!",
    hold:       "Hold it steady…",
    oneAtATime: "One sign at a time!",
    gotIt:      function (c) { return "Got it: " + c + "!"; },
    space:      "Added a space!",
    deleted:    "Oops, removed it!",
    cleared:    "Fresh start!",
    copied:     "Copied to your clipboard!",
    nothing:    "Nothing to copy yet!",
    stopped:    "Camera off. See you soon!",
    camError:   "Hmm, I can't see the camera.",
    service:    "I can't reach the sign reader right now.",
    connecting: "Connecting to the sign reader…"
  };

  var CAMERA_ERRORS = {
    insecure: {
      title: "The camera needs a safe address",
      text: "Browsers only allow webcams on <strong>localhost</strong> or <strong>https://</strong> pages. " +
            "Start a local server in the project folder (for example <code>python -m http.server</code>) " +
            "and open <code>http://localhost:8000</code>."
    },
    unsupported: {
      title: "This browser can't use the camera",
      text: "Please try a recent version of Chrome, Edge, Firefox or Safari."
    },
    denied: {
      title: "Camera access was blocked",
      text: "Allow the camera in your browser's address bar or site settings, then press <strong>Try again</strong>."
    },
    notFound: {
      title: "No camera found",
      text: "Plug in a webcam or check that your laptop camera is turned on, then try again."
    },
    busy: {
      title: "The camera is busy",
      text: "Another app or tab may be using it. Close it and press <strong>Try again</strong>."
    },
    generic: {
      title: "The camera didn't start",
      text: "Something went wrong while starting the camera. Please try again."
    }
  };

  /* -------------------------------------------------------------------
     State
     ------------------------------------------------------------------- */
  var stream = null;
  var cameraState = "off";          // off | starting | on | demo | error
  var message = [];                 // array of single characters (" " for space)
  var toneCounter = 0;              // cycles letter colors
  var lastHandSeenAt = 0;
  var statusHoldUntil = 0;          // keep "Got it" visible briefly
  var copyTimer = null;


  /* ===================================================================
     1. CAMERA
     =================================================================== */
  function setCameraState(state) {
    cameraState = state;
    screen.setAttribute("data-camera", state);
    laptop.setAttribute("data-camera", state);
    var active = state === "on" || state === "demo";
    btnStop.hidden = !active;
    btnStart.disabled = state === "starting";
    if (!active) {
      predBox.hidden = true;
      screen.classList.remove("is-locked");
      updateConfirmButton(null);
    }
    updateModeBadge();
  }

  function showPanel(title, html, buttonLabel) {
    panelTitle.textContent = title;
    panelText.innerHTML = html;
    btnStart.querySelector("span").textContent = buttonLabel || "Start camera";
  }

  function startCamera() {
    if (cameraState === "starting" || cameraState === "on") return;

    if (!window.isSecureContext) {
      return cameraFailed("insecure");
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return cameraFailed("unsupported");
    }

    setCameraState("starting");
    showPanel("Starting the camera…", "Your browser may ask for permission. Choose <strong>Allow</strong>.");
    setStatus(TEXT.starting);

    navigator.mediaDevices.getUserMedia(AI.CONFIG.camera.constraints)
      .then(function (s) {
        stream = s;
        video.srcObject = s;
        video.classList.toggle("is-unmirrored", !AI.CONFIG.camera.mirrorPreview);
        return video.play();
      })
      .then(function () {
        setCameraState("on");
        lastHandSeenAt = Date.now();
        setStatus(TEXT.showHand);
        announce("Camera on.");
        AI.start(video);
        btnStop.focus({ preventScroll: true });
      })
      .catch(function (err) {
        stopTracks();
        var name = err && err.name;
        if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") cameraFailed("denied");
        else if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") cameraFailed("notFound");
        else if (name === "NotReadableError" || name === "AbortError" || name === "TrackStartError") cameraFailed("busy");
        else cameraFailed("generic");
        console.warn("[SPEACH] camera error:", err);
      });
  }

  function cameraFailed(kind) {
    var e = CAMERA_ERRORS[kind] || CAMERA_ERRORS.generic;
    setCameraState("error");
    showPanel(e.title, e.text, "Try again");
    setStatus(TEXT.camError);
    announce(e.title + ". " + panelText.textContent);
  }

  /** Stops every camera track so the camera light turns off. */
  function stopTracks() {
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    if (video.srcObject) video.srcObject = null;
  }

  function stopCamera(silent) {
    AI.stop();
    stopTracks();
    setCameraState("off");
    showPanel("Camera is off", "Press the button and allow camera access. Webcams work on <strong>localhost</strong> or <strong>HTTPS</strong> pages, and your picture is never saved.");
    if (!silent) {
      setStatus(TEXT.stopped);
      announce("Camera off.");
      btnStart.focus({ preventScroll: true });
    }
  }

  /* Practice demo without a camera (only offered in mock mode) */
  function startDemo() {
    setCameraState("demo");
    setStatus(TEXT.oneAtATime);
    announce("Practice demo started. Letters are simulated.");
    AI.start(null);
    btnStop.focus({ preventScroll: true });
  }

  /* Always release the camera when leaving the page */
  window.addEventListener("pagehide", function () { AI.stop(); stopTracks(); });
  window.addEventListener("beforeunload", function () { stopTracks(); });


  /* ===================================================================
     2. RECOGNITION EVENTS
     =================================================================== */
  function displayLabel(label) {
    if (label === " ") return "␣";
    if (label === "DELETE") return "⌫";
    return label;
  }
  function spokenLabel(label) {
    if (label === " ") return "space";
    if (label === "DELETE") return "delete";
    return label;
  }

  function updateModeBadge() {
    var active = cameraState === "on" || cameraState === "demo";
    if (AI.isSimulated()) {
      modeBadge.hidden = false;           // always say it's simulated, even before starting
      modeBadge.setAttribute("data-mode", "mock");
      modeBadgeText.textContent = "Practice mode: letters are simulated, not read from your camera";
    } else {
      modeBadge.hidden = !active;
      modeBadge.setAttribute("data-mode", "live");
      modeBadgeText.textContent = "Live recognition";
    }
  }

  var lastShownChar = null;

  AI.onPrediction(function (pred, info) {
    if (cameraState !== "on" && cameraState !== "demo") return;

    var hasHand = pred.label !== null;
    if (hasHand) lastHandSeenAt = Date.now();

    // Prediction chip
    predBox.hidden = !hasHand;
    if (hasHand) {
      var shown = displayLabel(pred.label);
      if (shown !== lastShownChar) {
        predChar.textContent = shown;
        predChar.classList.remove("is-new");
        void predChar.offsetWidth;              // restart the pop animation
        predChar.classList.add("is-new");
        lastShownChar = shown;
      }
      predChar.setAttribute("aria-label", spokenLabel(pred.label));
      predConf.textContent = pred.confidence === null ? "–" : Math.round(pred.confidence * 100) + "%";
      predBox.querySelector(".camera__prediction-label").textContent =
        info.simulated ? "Seeing (simulated)" : "Seeing";
    } else {
      lastShownChar = null;
    }
    predHold.style.setProperty("--hold", info.progress.toFixed(2));
    screen.classList.toggle("is-locked", info.locked);

    updateConfirmButton(info.sure ? pred.label : null);

    // Buddy status (don't override a fresh "Got it!")
    if (Date.now() < statusHoldUntil) return;
    if (!hasHand && Date.now() - lastHandSeenAt > 1200) setStatus(TEXT.showHand);
    else if (info.locked) setStatus(TEXT.oneAtATime);
    else if (hasHand && info.sure) setStatus(TEXT.hold);
  });

  AI.onConfirm(function (label, meta) {
    if (label === " ") addSpace(true);
    else if (label === "DELETE") deleteLast(true);
    else addChar(label);

    if (label !== "DELETE") celebrate();
    setStatus(label === " " ? TEXT.space : label === "DELETE" ? TEXT.deleted : TEXT.gotIt(label));
    statusHoldUntil = Date.now() + 1100;
    if (meta && meta.how === "manual") btnConfirm.focus({ preventScroll: true });
  });

  AI.onStatus(function (status) {
    if (status === "connecting") setStatus(TEXT.connecting);
    if (status === "service-error" && (cameraState === "on" || cameraState === "demo")) {
      setStatus(TEXT.service);
      statusHoldUntil = Date.now() + 2500;
    }
  });

  function updateConfirmButton(label) {
    btnConfirm.disabled = !label;
    btnConfirmChr.textContent = label ? "“" + displayLabel(label) + "”" : "letter";
    btnConfirm.setAttribute("aria-label", label ? "Add " + spokenLabel(label) : "Add letter (nothing recognized yet)");
  }


  /* ===================================================================
     3. MESSAGE (speech bubble)
     =================================================================== */
  function makeCharEl(ch, animate) {
    var span = document.createElement("span");
    if (ch === " ") {
      span.className = "char char--space";
      span.textContent = " ";
    } else {
      span.className = "char";
      span.textContent = ch;
      span.setAttribute("data-tone", String(toneCounter++ % 5));
    }
    if (animate && !reduceMotion.matches) span.classList.add("is-new");
    return span;
  }

  function refreshMeta() {
    placeholder.hidden = message.length > 0;
    var n = message.length;
    countEl.textContent = n + (n === 1 ? " character" : " characters");
    btnDelete.disabled = n === 0;
    btnClear.disabled = n === 0;
    btnCopy.disabled = n === 0;
    messageEl.setAttribute("aria-label", n ? "Your message: " + message.join("") : "Your message, empty");
  }

  function addChar(ch) {
    message.push(ch);
    messageEl.appendChild(makeCharEl(ch, true));
    messageEl.scrollTop = messageEl.scrollHeight;
    refreshMeta();
    announce("Added " + ch + ". Message: " + message.join(""));
  }

  function addSpace(fromModel) {
    if (message.length && message[message.length - 1] === " ") return;   // no double spaces
    message.push(" ");
    messageEl.appendChild(makeCharEl(" ", true));
    refreshMeta();
    if (!fromModel) { setStatus(TEXT.space); statusHoldUntil = Date.now() + 900; }
    announce("Space added.");
  }

  function deleteLast(fromModel) {
    if (!message.length) return;
    var removed = message.pop();
    var last = messageEl.querySelector(".char:last-of-type");
    if (last) last.remove();
    if (removed !== " ") toneCounter = Math.max(0, toneCounter - 1);
    refreshMeta();
    if (!fromModel) { setStatus(TEXT.deleted); statusHoldUntil = Date.now() + 900; }
    announce("Deleted " + spokenLabel(removed) + ".");
  }

  function clearMessage() {
    if (!message.length) return;
    message = [];
    toneCounter = 0;
    messageEl.querySelectorAll(".char").forEach(function (el) { el.remove(); });
    refreshMeta();
    setStatus(TEXT.cleared);
    statusHoldUntil = Date.now() + 900;
    announce("Message cleared.");
  }

  function copyMessage() {
    var text = message.join("").trim();
    if (!text) { setStatus(TEXT.nothing); return; }

    var done = function () {
      btnCopyLabel.textContent = "Copied!";
      setStatus(TEXT.copied);
      statusHoldUntil = Date.now() + 1200;
      announce("Copied to clipboard.");
      clearTimeout(copyTimer);
      copyTimer = setTimeout(function () { btnCopyLabel.textContent = "Copy"; }, 1600);
    };

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text) && done(); });
    } else if (legacyCopy(text)) {
      done();
    }
  }

  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }


  /* ===================================================================
     4. PEACH BUDDY
     =================================================================== */
  var lastStatus = "";
  function setStatus(text) {
    if (text === lastStatus) return;      // only animate real changes
    lastStatus = text;
    buddyStatus.textContent = text;
    buddyStatus.classList.remove("is-changed");
    void buddyStatus.offsetWidth;
    buddyStatus.classList.add("is-changed");
  }

  function celebrate() {
    // Happy hop (moves the original image, never reshapes it)
    buddy.classList.remove("is-happy");
    void buddy.offsetWidth;
    buddy.classList.add("is-happy");

    if (reduceMotion.matches) return;

    var pieces = ["twinkle.png", "star.png", "twinkle-small.png", "hearts.png", "twinkle.png", "star.png"];
    pieces.forEach(function (file, i) {
      var img = document.createElement("img");
      img.src = "assets/images/garden/" + file;
      img.alt = "";
      img.className = "burst";
      var angle = (Math.PI * 2 * i) / pieces.length - Math.PI / 2 + (Math.random() - .5) * .5;
      var dist = 55 + Math.random() * 35;
      img.style.setProperty("--dx", Math.cos(angle) * dist + "%");
      img.style.setProperty("--dy", Math.sin(angle) * dist + "%");
      img.style.setProperty("--size", 16 + Math.round(Math.random() * 14) + "px");
      img.style.setProperty("--spin", (Math.random() > .5 ? 1 : -1) * 120 + "deg");
      img.addEventListener("animationend", function () { img.remove(); });
      sparkleLayer.appendChild(img);
    });
  }

  function announce(text) {
    announcer.textContent = "";
    // small delay so screen readers notice repeated messages
    setTimeout(function () { announcer.textContent = text; }, 30);
  }


  /* ===================================================================
     WIRE UP
     =================================================================== */
  btnStart.addEventListener("click", startCamera);
  btnStop.addEventListener("click", function () { stopCamera(false); });
  btnDemo.addEventListener("click", startDemo);
  btnConfirm.addEventListener("click", function () { AI.confirmCurrent(); });
  btnSpace.addEventListener("click", function () { addSpace(false); });
  btnDelete.addEventListener("click", function () { deleteLast(false); });
  btnClear.addEventListener("click", clearMessage);
  btnCopy.addEventListener("click", copyMessage);

  btnDemo.hidden = !AI.isSimulated();
  privacyText.textContent = AI.privacyNote();
  setCameraState("off");
  refreshMeta();
  setStatus(TEXT.ready);
})();
