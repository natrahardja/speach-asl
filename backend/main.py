
from pathlib import Path

import tensorflow as tf
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from keras.models import load_model

app = FastAPI()

MODEL_PATH = Path(__file__).resolve().parent / "models" / "best_asl_model_v5_webcam_repacked.keras"
LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
model = load_model(MODEL_PATH, compile=False)

# Allow frontend to communicate with backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():
    return {
        "message": "Sign Language Interpreter Backend is running!"
    }

@app.get("/api/health")
@app.get("/health")
def health_check():
    return {
        "status": "OK",
        "backend": "Running"
    }



@app.post("/api/frame")
async def receive_frame(request: Request):
    content_type = request.headers.get("content-type", "").split(";")[0].strip()
    if content_type != "image/jpeg":
        raise HTTPException(status_code=415, detail="Expected an image/jpeg frame")

    image_bytes = await request.body()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Image frame is empty")

    try:
        image = tf.io.decode_jpeg(image_bytes, channels=3)
        image = tf.image.resize(image, (160, 160), method="bilinear")
    except tf.errors.InvalidArgumentError as exc:
        raise HTTPException(status_code=400, detail="Could not decode the JPEG frame") from exc

    image_batch = tf.expand_dims(image, axis=0)
    scores = model(image_batch, training=False).numpy()[0]
    predicted_index = int(tf.argmax(scores).numpy())

    return {
        "status": "received",
        "content_type": content_type,
        "size_bytes": len(image_bytes),
        "index": predicted_index,
        "letter": LABELS[predicted_index],
        "confidence": float(scores[predicted_index]),
    }

@app.get("/api/test")
def test_connection():
    return {
        "message": "Hello from FastAPI!",
        "status": "Connection successful"
    }
