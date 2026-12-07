from datetime import datetime
from typing import List
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="Drishti Screening API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

GRADE_LABELS = {
    0: "No DR",
    1: "Mild NPDR",
    2: "Moderate NPDR",
    3: "Severe NPDR",
    4: "Proliferative DR",
}


class ScreeningRequest(BaseModel):
    patient_id: str = Field(default="PT-1042", min_length=1, max_length=64)
    eye_side: str = Field(default="OD (Right Eye)")
    filename: str = Field(default="fundus_scan.png")


class ShapFeature(BaseModel):
    name: str
    value: float


class GradCamHotspot(BaseModel):
    x: float
    y: float
    r: float
    intensity: float


class ScreeningResponse(BaseModel):
    case_id: str
    patient_id: str
    eye_side: str
    icdr_grade: int
    icdr_label: str
    probabilities: List[float]
    dme_risk: str
    iqa_score: int
    recommendation: str
    shap_features: List[ShapFeature]
    gradcam_hotspots: List[GradCamHotspot]
    created_at: str


QUEUE_STORE: List[ScreeningResponse] = []


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "drishti-backend", "queue_size": len(QUEUE_STORE)}


@app.get("/queue")
def get_queue():
    return {"items": [item.model_dump() for item in QUEUE_STORE]}


@app.post("/predict", response_model=ScreeningResponse)
def predict_screening(req: ScreeningRequest):
    seed = sum(ord(ch) for ch in f"{req.patient_id}:{req.filename}:{req.eye_side}")
    grade = seed % 5

    base = [0.12, 0.16, 0.22, 0.20, 0.30]
    rotated = [base[(idx - grade + 5) % 5] for idx in range(5)]
    total = sum(rotated)
    probs = [round(v / total, 3) for v in rotated]

    dme_risk = "Elevated" if grade >= 2 else "Low"
    iqa_score = 84 + (seed % 14)

    if grade >= 3:
        recommendation = "Urgent vitreoretinal specialist referral recommended within 2 weeks."
    elif grade == 2:
        recommendation = "Ophthalmology referral advised within 1-3 months with OCT macular assessment."
    else:
        recommendation = "Routine annual diabetic retinopathy screening; maintain glycemic control."

    response = ScreeningResponse(
        case_id=f"CASE-{1000 + (seed % 8999)}",
        patient_id=req.patient_id,
        eye_side=req.eye_side,
        icdr_grade=grade,
        icdr_label=GRADE_LABELS[grade],
        probabilities=probs,
        dme_risk=dme_risk,
        iqa_score=iqa_score,
        recommendation=recommendation,
        shap_features=[
            ShapFeature(name="Hard Exudate Density", value=0.34 if grade >= 2 else -0.12),
            ShapFeature(name="Microaneurysm Count", value=0.27 if grade >= 1 else -0.18),
            ShapFeature(name="Foveal Vessel Tortuosity", value=0.19 if grade >= 2 else -0.09),
            ShapFeature(name="Media Illumination Quality", value=0.11),
        ],
        gradcam_hotspots=[
            GradCamHotspot(x=0.64, y=0.47, r=0.15, intensity=0.9),
            GradCamHotspot(x=0.56, y: 0.54, r=0.11, intensity=0.65),
        ],
        created_at=datetime.utcnow().isoformat() + "Z",
    )

    QUEUE_STORE.insert(0, response)
    return response
