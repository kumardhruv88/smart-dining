"""Conversational checkout: phone → OTP → order, all via the Next.js API."""
import logging

import httpx

from config import HTTP_TIMEOUT_SECONDS, NEXT_PUBLIC_APP_URL, internal_headers

logger = logging.getLogger(__name__)


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS, headers=internal_headers())


async def send_otp_via_chat(phone: str) -> dict:
    try:
        async with _client() as c:
            r = await c.post(f"{NEXT_PUBLIC_APP_URL}/api/otp/send", json={"phone": phone})
            if r.status_code == 200:
                return {"success": True}
            return {"success": False, "message": r.json().get("error", "Couldn't send the OTP.")}
    except Exception as e:
        logger.error(f"send_otp_via_chat error: {e!r}")
        return {"success": False, "message": "OTP service is unreachable right now."}


async def verify_otp_via_chat(phone: str, otp: str) -> dict:
    try:
        async with _client() as c:
            r = await c.post(f"{NEXT_PUBLIC_APP_URL}/api/otp/verify", json={"phone": phone, "otp": otp})
            data = r.json()
            if r.status_code == 200 and data.get("token"):
                return {"success": True, "token": data["token"]}
            if data.get("locked"):
                return {"success": False, "message": "Too many attempts. Please wait 5 minutes and try again."}
            if data.get("attemptsRemaining") is not None:
                return {"success": False, "message": f"That code didn't match — {data['attemptsRemaining']} tries left."}
            return {"success": False, "message": data.get("error", "OTP verification failed.")}
    except Exception as e:
        logger.error(f"verify_otp_via_chat error: {e!r}")
        return {"success": False, "message": "Verification service is unavailable. Please try again."}


async def place_order_via_chat(session_id: str, customer_name: str, customer_phone: str,
                               verification_token: str, table_id: str) -> dict:
    try:
        async with _client() as c:
            r = await c.post(
                f"{NEXT_PUBLIC_APP_URL}/api/session/{session_id}/order",
                json={"customerName": customer_name, "customerPhone": customer_phone,
                      "verificationToken": verification_token},
            )
            data = r.json()
            if r.status_code in (200, 201) and data.get("orderId"):
                order_id = data["orderId"]
                return {
                    "success": True,
                    "orderId": order_id,
                    "estimatedWait": data.get("estimatedWait", 20),
                    "redirectUrl": f"/table/{table_id}/confirmation?orderId={order_id}",
                }
            return {"success": False, "message": data.get("error", "Couldn't place the order.")}
    except Exception as e:
        logger.error(f"place_order_via_chat error: {e!r}")
        return {"success": False, "message": "Order service is unreachable. Please use the Checkout button."}


async def get_order_status(order_id: str) -> dict | None:
    try:
        async with _client() as c:
            r = await c.get(f"{NEXT_PUBLIC_APP_URL}/api/order/{order_id}")
            if r.status_code == 200:
                return r.json().get("order")
    except Exception as e:
        logger.error(f"get_order_status error: {e!r}")
    return None
