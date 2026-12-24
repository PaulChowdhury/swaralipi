# SwaraLipi (स्वरलिपि)

An app that listens to audio (via browser tab capture, live mic, or file upload) and converts it into **Hindustani classical musical notes (Swaras)** relative to a chosen tonic (**Sa**), with downloadable **PDF** export.

## Project Structure

```text
SwaraLipi/
├── backend/                  # Python FastAPI server (librosa + fpdf2)
│   ├── main.py               # /health, /api/analyze, /api/export-pdf
│   ├── audio_engine.py       # librosa.pyin pitch extraction & Hz -> Swara mapping
│   ├── pdf_exporter.py       # fpdf2 PDF generator
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/                 # Vite + React app
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx
│       ├── index.css
│       ├── App.jsx
│       ├── components/
│       │   ├── TabRecorder.jsx
│       │   └── SwaraDisplay.jsx
│       └── utils/
│           └── api.js
└── README.md
```

## Quick Start (Local)

### 1. Start the Backend
Requires Python 3.10+ and `ffmpeg` installed on your machine (`brew install ffmpeg` on macOS).

```bash
cd /Users/paulchowdhury/Documents/SwaraLipi/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

API docs will be available at `http://localhost:8000/docs`.

### 2. Start the Frontend
In a second terminal:

```bash
cd /Users/paulchowdhury/Documents/SwaraLipi/frontend
npm install
npm run dev
```

Open `http://localhost:5173` in Chrome.
