from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from llm import generate_response


class AnalyzeRequest(BaseModel):
    prompt: str | None = None
    language: str = "en-US"
    image_base64: str | None = None


class AnalyzeResponse(BaseModel):
    response: str


app = FastAPI(title="Screen Sharing LLM Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_screen(payload: AnalyzeRequest) -> AnalyzeResponse:
    try:
        output = generate_response(
            prompt=payload.prompt or "",
            language=payload.language,
            image_base64=payload.image_base64,
        )
        return AnalyzeResponse(response=output)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Failed to generate AI response.") from exc
