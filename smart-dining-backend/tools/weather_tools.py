import httpx
import logging
from datetime import datetime, timedelta
import asyncio

logger = logging.getLogger(__name__)

# Simple in-memory cache to avoid hitting the API too frequently
_weather_cache = {
    "data": None,
    "expires_at": datetime.min
}

async def get_current_weather(city: str = "New Delhi") -> str:
    """Fetches the current weather for a given city and returns a short summary string."""
    now = datetime.now()
    if _weather_cache["data"] and now < _weather_cache["expires_at"]:
        return _weather_cache["data"]
        
    try:
        # Using wttr.in for a simple text-based weather response (format 3 is 'condition, temperature')
        url = f"https://wttr.in/{city.replace(' ', '+')}?format=3"
        async with httpx.AsyncClient(timeout=3.0) as client:
            response = await client.get(url)
            
        if response.status_code == 200:
            weather_text = response.text.strip()
            # Clean up the wttr.in output which usually looks like: "New Delhi: ☀️   +35°C"
            if ":" in weather_text:
                weather_text = weather_text.split(":", 1)[1].strip()
            
            _weather_cache["data"] = weather_text
            _weather_cache["expires_at"] = now + timedelta(minutes=30)
            return weather_text
    except Exception as e:
        logger.warning(f"Failed to fetch weather: {e}")
    
    return ""
