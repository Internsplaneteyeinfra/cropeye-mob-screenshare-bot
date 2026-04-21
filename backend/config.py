import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()

@dataclass(frozen=True)
class Settings:
    gemini_api_key: str
    model_name: str
    temperature: float
    default_prompt: str


def get_settings() -> Settings:
    return Settings(
        gemini_api_key=os.getenv("GEMINI_API_KEY", ""),
        model_name=os.getenv("GEMINI_MODEL", "gemini-3-flash-preview"),
        temperature=float(os.getenv("GEMINI_TEMPERATURE", "0.7")),
        default_prompt="Explain what you see on my screen right now in a concise way.",
    )
