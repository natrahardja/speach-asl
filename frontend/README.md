# SPEACH! Frontend

The frontend uses the SPEACH! HTML, CSS, and JavaScript pages. Vite serves the static files during development.

## Run

From this folder, run:

```powershell
npm.cmd run dev
```

Open the `Local` URL printed by Vite. The root page redirects to `/speach/index.html`.

The translator sends camera frames to the FastAPI backend at `http://127.0.0.1:8000/api/frame`. Start that backend from `../backend` with the `backend/.venv-keras` Python environment.

Background integration and design notes are preserved under `docs/speach/`.