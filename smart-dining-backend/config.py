"""Central configuration — every tunable comes from the environment."""
import os
from dotenv import load_dotenv

load_dotenv()


def _bool(name: str, default: bool) -> bool:
    return os.getenv(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


# ── LLM ──────────────────────────────────────────────────────────────────────
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
# Model names are env-driven: if Groq retires a model, change the HF secret —
# no code change needed. Check current models at https://console.groq.com/docs/models
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")             # recommendations / group / greeting
NLU_MODEL = os.getenv("NLU_MODEL", "openai/gpt-oss-20b")                 # intent classification (fast)
# Used automatically when the primary model errors, times out or is rate-limited.
GROQ_FALLBACK_MODEL = os.getenv("GROQ_FALLBACK_MODEL", "openai/gpt-oss-20b")
# Reasoning models (gpt-oss, qwen3) think before answering; keep it short for chat latency.
REASONING_EFFORT = os.getenv("REASONING_EFFORT", "low")
LLM_TIMEOUT_SECONDS = float(os.getenv("LLM_TIMEOUT_SECONDS", "12"))
LLM_MAX_RETRIES = int(os.getenv("LLM_MAX_RETRIES", "0"))  # fallback model is the retry
# Sentiment uses fast heuristics by default; set true to add an LLM call per message.
ENABLE_LLM_SENTIMENT = _bool("ENABLE_LLM_SENTIMENT", False)
# Rewrite template replies (cart/checkout/order) in Zara's warm voice via the fast model
HUMANIZE_REPLIES = _bool("HUMANIZE_REPLIES", True)

# ── Infra ────────────────────────────────────────────────────────────────────
REDIS_URL = os.getenv("REDIS_URL", "")
VECTOR_STORE = "faiss"
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")

# Public URL of the Next.js app (menu, cart, OTP and order APIs live there).
NEXT_PUBLIC_APP_URL = os.getenv(
    "NEXT_PUBLIC_APP_URL", "https://smart-dining-self.vercel.app"
).rstrip("/")
HTTP_TIMEOUT_SECONDS = float(os.getenv("HTTP_TIMEOUT_SECONDS", "15"))
MENU_REFRESH_SECONDS = int(os.getenv("MENU_REFRESH_SECONDS", "600"))

# Shared secret for server-to-server calls to the Next.js API.
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "")

# Comma-separated list of allowed browser origins ("*" = any).
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]

# ── Business rules ───────────────────────────────────────────────────────────
RESTAURANT_NAME = os.getenv("RESTAURANT_NAME", "Spice Garden")
MAX_QTY_PER_ITEM = int(os.getenv("MAX_QTY_PER_ITEM", "20"))
MAX_MESSAGE_CHARS = int(os.getenv("MAX_MESSAGE_CHARS", "500"))


def internal_headers() -> dict:
    """Headers that authenticate this service to the Next.js internal routes."""
    headers = {"x-internal-request": "true"}
    if INTERNAL_API_KEY:
        headers["x-internal-key"] = INTERNAL_API_KEY
    return headers
