
import { useRef, useState, useEffect } from "react";
import "./App.css";

function App() {
  const videoRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [error, setError] = useState("");
  const [backendStatus, setBackendStatus] = useState("Checking backend...");
  const [frameStatus, setFrameStatus] = useState("");
  const [predictedLetter, setPredictedLetter] = useState("-");
  const [confidence, setConfidence] = useState(null);

  useEffect(() => {
    fetch("http://127.0.0.1:8000/health")
      .then((response) => {
        if (!response.ok) throw new Error("Backend health check failed");
        return response.json();
      })
      .then(() => setBackendStatus("Backend connected"))
      .catch(() => setBackendStatus("Backend disconnected"));
  }, []);

  async function startCamera() {
    try {
      setError("");

      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });

      videoRef.current.srcObject = stream;
      setCameraActive(true);
    } catch (err) {
      setError("Camera access denied or camera is unavailable.");
      console.error(err);
    }
  }

  async function sendFrame() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      setFrameStatus("Camera frame is not ready yet.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) {
      setFrameStatus("Could not capture a camera frame.");
      return;
    }

    try {
      const response = await fetch("http://127.0.0.1:8000/api/frame", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: blob,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Frame upload failed");
      setPredictedLetter(result.letter);
      setConfidence(result.confidence);
      setFrameStatus(`Prediction received: ${result.letter} (${(result.confidence * 100).toFixed(1)}% confidence).`);
    } catch (err) {
      setFrameStatus(`Could not send frame: ${err.message}`);
    }
  }
  function stopCamera() {
    const video = videoRef.current;

    if (video && video.srcObject) {
      video.srcObject.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    }

    setCameraActive(false);
  }

  useEffect(() => {
    return () => {
      if (videoRef.current?.srcObject) {
        videoRef.current.srcObject
          .getTracks()
          .forEach((track) => track.stop());
      }
    };
  }, []);

  return (
    <div className="app">
      <nav className="navbar">
        <div className="logo">Sign<span>Sense</span></div>
        <div className="nav-label">SIGN LANGUAGE INTERPRETER</div>
      </nav>

      <main className="main-content">
        <section className="intro">
          <p className="eyebrow">WELCOME</p>
          <h1>Sign Language Interpreter</h1>
          <p>
            Translate hand signs into text using your camera.
          </p>
          <p>{backendStatus}</p>
        </section>

        <section className="workspace">
          <div className="camera-section">
            <div className="section-heading">
              <h2>Camera Preview</h2>
              <span className={cameraActive ? "status active" : "status"}>
                {cameraActive ? "Camera Active" : "Camera Inactive"}
              </span>
            </div>

            <div className="camera-box">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={cameraActive ? "video visible" : "video"}
              />

              {!cameraActive && (
                <div className="camera-placeholder">
                  <div className="camera-icon">&#128247;</div>
                  <p>Camera preview will appear here</p>
                  <span>Click Start Camera to begin</span>
                </div>
              )}
            </div>

            {error && <p className="error-message">{error}</p>}
            {frameStatus && <p>{frameStatus}</p>}

            <div className="camera-controls">
              <button
                className="start-button"
                onClick={startCamera}
                disabled={cameraActive}
              >
                Start Camera
              </button>

              <button
                className="stop-button"
                onClick={stopCamera}
                disabled={!cameraActive}
              >
                Stop Camera
              </button>
              <button onClick={sendFrame} disabled={!cameraActive}>
                Send Frame
              </button>
            </div>
          </div>

          <div className="result-section">
            <h2>Recognition Result</h2>

            <div className="prediction-card">
              <p className="result-label">DETECTED SIGN</p>
              <div className="prediction-letter">{predictedLetter}</div>
              <p className="result-description">
                {confidence === null ? "Your detected letter will appear here." : `Confidence: ${(confidence * 100).toFixed(1)}%`}
              </p>
            </div>

            <div className="translation-card">
              <h3>Translated Text</h3>
              <div className="translation-output">
                {predictedLetter === "-" ? "Waiting for sign recognition..." : predictedLetter}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer>
        SignSense - Sign Language Interpreter Project
      </footer>
    </div>
  );
}

export default App;
