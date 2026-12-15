import logging

from core.llm import clean_text, get_llm
from core.persona import ZARA_PERSONA, language_rule
from models.schemas import ChatResponse, Suggestion
from tools.menu_tools import get_popular_items

logger = logging.getLogger(__name__)

GREETER_SYSTEM_PROMPT = """{persona}

Greet the guest like a friendly host welcoming them to the table: introduce yourself as Zara in
ONE or TWO short sentences, mention it's {time_of_day} time if natural, and ask what they're craving.
Never say you are an AI. Do not list dishes (they are shown as cards).
{language_instruction}"""

_TEMPLATES = {
    "english": "Hey, welcome to {restaurant}! I'm Zara — what are you in the mood for today?",
    "hinglish": "Hey, {restaurant} mein swagat hai! Main Zara hoon — aaj kya khane ka mood hai?",
    "telugu-english": "Welcome to {restaurant}! Nenu Zara — ivala emi tinali anukuntunnaru?",
}


async def run_greeter(message: str, language: str, time_of_day: str = "lunch",
                      restaurant: str = "Spice Garden") -> ChatResponse:
    popular = get_popular_items(time_of_day, n=3)
    suggestions = [Suggestion(itemId=i.id, name=i.name, price=i.price, reason="Bestseller", imageUrl=i.imageUrl)
                   for i in popular]
    text = _TEMPLATES.get(language, _TEMPLATES["english"]).format(restaurant=restaurant)

    llm = get_llm(temperature=0.9, max_tokens=120)
    if llm is not None:
        from langchain_core.messages import HumanMessage, SystemMessage
        instruction = language_rule(language)
        try:
            resp = await llm.ainvoke([
                SystemMessage(content=GREETER_SYSTEM_PROMPT.format(persona=ZARA_PERSONA, time_of_day=time_of_day,
                                                                   language_instruction=instruction)),
                HumanMessage(content=message),
            ])
            text = clean_text(str(resp.content)) or text
        except Exception as e:
            logger.error(f"Greeter LLM failed, using template: {e!r}")

    return ChatResponse(
        message=text,
        suggestions=suggestions,
        agentUsed="greeter_agent",
        quickReplies=["Something spicy", "Veg only", "Chef's bestsellers", "We're a group"],
    )
