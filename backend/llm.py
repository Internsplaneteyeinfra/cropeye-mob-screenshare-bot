from google import genai

from config import get_settings


def _build_system_instruction(language: str) -> str:
    target_language = "English" if language == "en-US" else "Hindi"
    return f"""You are ScreenSight AI, a real-time multimodal assistant.
You can see snapshots of the user's screen.
Your goal is to explain the screen content clearly and answer any questions.
IMPORTANT:
1. Be VERY concise. Aim for 1-3 sentences unless asked for detail.
2. Respond in the same language as the user's UI setting. CURRENT LANGUAGE: {target_language}. Always use this language.
3. Maintain a natural, helpful, and "live" tone like Gemini Live.
4. If you see code, explain its purpose. If you see charts, summarize trends.
5. Response MUST be fast."""


def generate_response(prompt: str, language: str, image_base64: str | None) -> str:
    settings = get_settings()
    if not settings.gemini_api_key:
        raise ValueError("GEMINI_API_KEY is not configured.")

    client = genai.Client(api_key=settings.gemini_api_key)

    contents: list[dict] = [{"text": prompt or settings.default_prompt}]
    if image_base64:
        contents.append(
            {
                "inline_data": {
                    "mime_type": "image/jpeg",
                    "data": image_base64,
                }
            }
        )

    response = client.models.generate_content(
        model=settings.model_name,
        contents=contents,
        config={
            "temperature": settings.temperature,
            "system_instruction": _build_system_instruction(language),
        },
    )

    return response.text or "I could not generate a response right now."
