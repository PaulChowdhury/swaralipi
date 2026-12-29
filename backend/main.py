import io
import os
import tempfile
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from audio_engine import analyze_audio
from pdf_exporter import generate_sargam_pdf
from hindustani_pitch import LAST_DEBUG

app = FastAPI(title="SwaraLipi API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PdfExportRequest(BaseModel):
    song_title: str = "Untitled Song"
    sa_tonic: str = "C#"
    notes: list[str]


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "SwaraLipi API"}


@app.post("/api/analyze")
async def analyze(
    file: UploadFile = File(...),
    sa_tonic: str = Form("C#"),
    min_note_duration: float = Form(0.06),
    use_hpss: bool = Form(False),
    auto_detect_sa: str = Form("true"),
    auto_smoothing: str = Form("false"),
    is_instrumental: str = Form("false"),
    raag_override: str = Form("Auto"),
    confidence_threshold: float = Form(0.45),
):
    suffix = os.path.splitext(file.filename or "audio.webm")[1] or ".webm"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = tmp.name

    auto_detect = str(auto_detect_sa).strip().lower() in ("true", "1", "yes", "on")
    auto_smooth = str(auto_smoothing).strip().lower() in ("true", "1", "yes", "on")
    instrumental = str(is_instrumental).strip().lower() in ("true", "1", "yes", "on")
    raag = raag_override.strip() if raag_override else "Auto"

    try:
        detected_tonic, notes, debug = analyze_audio(
            file_path=tmp_path,
            sa_tonic=sa_tonic,
            min_note_duration_sec=min_note_duration,
            use_hpss=use_hpss,
            auto_detect_sa=auto_detect,
            auto_smoothing=auto_smooth,
            is_instrumental=instrumental,
            raag_override=raag,
            confidence_threshold=confidence_threshold,
        )
        return {"sa_tonic": detected_tonic, "count": len(notes), "notes": notes, "debug": debug}
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


@app.post("/api/export-pdf")
def export_pdf(payload: PdfExportRequest):
    pdf_bytes = generate_sargam_pdf(
        song_title=payload.song_title,
        sa_tonic=payload.sa_tonic,
        notes=payload.notes,
    )
    safe_name = "".join(c for c in payload.song_title if c.isalnum() or c in (" ", "-", "_")).strip() or "sargam"
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'},
    )


# Serve the built React frontend (when running inside the single Docker container)
static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.isdir(static_dir):
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")
