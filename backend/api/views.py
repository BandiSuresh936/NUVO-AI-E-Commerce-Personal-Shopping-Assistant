import json
import hashlib
import hmac
import logging
import math
import os
import re
import secrets
from smtplib import SMTPException
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.mail import send_mail
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from .models import Account, Order, Product

logger = logging.getLogger(__name__)


def _response(data, status=200):
    response = JsonResponse(data, status=status, safe=False)
    response["Access-Control-Allow-Origin"] = "*"
    response["Access-Control-Allow-Headers"] = "Content-Type, X-Auth-Token"
    response["Access-Control-Allow-Methods"] = "GET, POST, PATCH, OPTIONS"
    return response


def _payload(request):
    try:
        return json.loads(request.body or "{}")
    except (TypeError, ValueError, json.JSONDecodeError):
        return None


def _account(request, admin=False):
    token = request.headers.get("X-Auth-Token", "")
    account = Account.objects.filter(token=token).first()
    if not account or (admin and not account.is_admin):
        return None
    return account


def _password(value):
    return make_password(str(value))


def _legacy_password_matches(value, encoded):
    legacy_hash = hashlib.sha256(str(value).encode("utf-8")).hexdigest()
    return hmac.compare_digest(legacy_hash, encoded)


def normalize_phone_number(phone):
    if phone is None:
        return ""
    value = str(phone).strip()
    if not value:
        return ""
    digits = re.sub(r"\D", "", value)
    if not digits:
        return ""
    if len(digits) == 10:
        return f"+91{digits}"
    if len(digits) == 12 and digits.startswith("91"):
        return f"+{digits}"
    if value.startswith("+"):
        return value
    return f"+{digits}"


def _human_status_name(status):
    status_map = {
        "placed": "Placed",
        "pending": "Pending",
        "confirmed": "Confirmed",
        "processing": "Processing",
        "shipped": "Shipped",
        "out_for_delivery": "Out for Delivery",
        "delivered": "Delivered",
        "cancelled": "Cancelled",
    }
    return status_map.get(str(status or "").strip().lower(), str(status or "").strip().title())


def send_twilio_sms(to_number, body):
    sid = os.getenv("TWILIO_ACCOUNT_SID")
    token = os.getenv("TWILIO_AUTH_TOKEN")
    sender = os.getenv("TWILIO_FROM_NUMBER")
    phone_number = normalize_phone_number(to_number)
    missing_configuration = [
        name for name, value in (
            ("TWILIO_ACCOUNT_SID", sid),
            ("TWILIO_AUTH_TOKEN", token),
            ("TWILIO_FROM_NUMBER", sender),
        ) if not value
    ]
    if missing_configuration:
        logger.warning("Twilio SMS is disabled; missing configuration: %s", ", ".join(missing_configuration))
        return False
    if not re.fullmatch(r"\+[1-9]\d{7,14}", phone_number):
        logger.warning("Twilio SMS skipped because the recipient phone number is missing or invalid")
        return False
    try:
        payload = urlencode({"To": phone_number, "From": sender, "Body": body}).encode()
        request = Request(f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", data=payload)
        import base64
        request.add_header("Authorization", "Basic " + base64.b64encode(f"{sid}:{token}".encode()).decode())
        urlopen(request, timeout=10)
        return True
    except HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        try:
            provider_response = json.loads(detail)
            provider_code = provider_response.get("code", "unknown") if isinstance(provider_response, dict) else "unknown"
        except (TypeError, ValueError):
            provider_code = "unknown"
        logger.error("Twilio rejected the SMS request (HTTP %s, error code %s)", error.code, provider_code)
        return False
    except (URLError, TimeoutError, OSError) as error:
        logger.error("Twilio SMS request failed: %s", error)
        return False


def send_order_status_sms(order):
    message = f"NUVO: Your order #{order.id} is now {_human_status_name(order.status)}."
    return send_twilio_sms(order.customer_phone, message)


def send_order_confirmation_sms(order):
    message = (
        f"NUVO: Your order #{order.id} has been placed successfully. "
        f"Total: INR {order.total}. Status: {_human_status_name(order.status)}."
    )
    return send_twilio_sms(order.customer_phone, message)


def send_order_confirmation_email(order):
    recipient = str(order.customer_email or "").strip()
    if not settings.EMAIL_HOST or not settings.DEFAULT_FROM_EMAIL:
        logger.warning("Order confirmation email is disabled; SMTP host or sender is missing")
        return False
    if not recipient:
        logger.warning("Order confirmation email skipped because the recipient address is missing")
        return False
    if settings.EMAIL_USE_TLS and settings.EMAIL_USE_SSL:
        logger.error("Order confirmation email failed because SMTP TLS and SSL are both enabled")
        return False

    subject = f"NUVO order confirmation #{order.id}"
    message = (
        f"Hi {order.customer_name},\n\n"
        f"Your order #{order.id} has been placed successfully.\n"
        f"Total: ₹{order.total}\n"
        f"Status: {_human_status_name(order.status)}\n\n"
        "Thank you for shopping with NUVO."
    )
    try:
        return send_mail(
            subject,
            message,
            settings.DEFAULT_FROM_EMAIL,
            [recipient],
            fail_silently=False,
        ) == 1
    except (SMTPException, OSError, ValueError) as error:
        logger.error("Could not send order confirmation email for order %s: %s", order.id, error)
        return False


@csrf_exempt
def auth(request):
    if request.method == "OPTIONS":
        return _response({}, status=204)
    payload = _payload(request)
    if not payload:
        return _response({"error": "invalid JSON payload"}, status=400)
    action = payload.get("action", "login")
    email = str(payload.get("email", "")).strip().lower()
    if action == "register":
        required = ["name", "phone", "password"]
        if not email or any(not payload.get(field) for field in required):
            return _response({"error": "name, email, phone and password are required"}, status=400)
        if Account.objects.filter(email=email).exists():
            return _response({"error": "account already exists"}, status=409)
        account = Account.objects.create(name=payload["name"], email=email, phone=payload["phone"], password_hash=_password(payload["password"]), token=secrets.token_urlsafe(32))
    else:
        account = Account.objects.filter(email=email).first()
        password = str(payload.get("password", ""))
        if not account or not (
            check_password(password, account.password_hash)
            or _legacy_password_matches(password, account.password_hash)
        ):
            return _response({"error": "invalid email or password"}, status=401)
        if _legacy_password_matches(password, account.password_hash):
            account.password_hash = _password(password)
        account.token = secrets.token_urlsafe(32)
        account.save(update_fields=["token", "password_hash"])
    return _response({"token": account.token, "user": {"name": account.name, "email": account.email, "phone": account.phone, "is_admin": account.is_admin}})


def health(request):
    return _response({"status": "ok", "service": "nuvo-api"})


def api_root(request):
    return _response({
        "service": "nuvo-api",
        "endpoints": {
            "health": "/api/health/",
            "products": "/api/products/",
            "auth": "/api/auth/",
            "orders": "/api/orders/",
        },
    })


@csrf_exempt
def products(request):
    if request.method == "OPTIONS":
        return _response({}, status=204)
    if request.method == "GET":
        admin = _account(request, admin=True)
        queryset = Product.objects.all() if admin else Product.objects.filter(is_active=True)
        queryset = queryset.order_by("category", "title")
        data = list(queryset.values("id", "title", "category", "price", "description", "image", "is_active"))
        return _response(data)
    account = _account(request, admin=True)
    if not account:
        return _response({"error": "admin login required"}, status=401)
    payload = _payload(request) or {}
    if request.method == "POST":
        required = ["title", "category", "price"]
        if any(not payload.get(field) for field in required):
            return _response({"error": "title, category and price are required"}, status=400)
        product = Product.objects.create(title=payload["title"], category=payload["category"], price=payload["price"], description=payload.get("description", ""), image=payload.get("image", ""))
        return _response({"id": product.id, "title": product.title}, status=201)
    return _response({"error": "method not allowed"}, status=405)


@csrf_exempt
def product_detail(request, product_id):
    if request.method == "OPTIONS":
        return _response({}, status=204)
    account = _account(request, admin=True)
    if not account:
        return _response({"error": "admin login required"}, status=401)
    product = Product.objects.filter(id=product_id).first()
    if not product:
        return _response({"error": "product not found"}, status=404)
    if request.method == "PATCH":
        payload = _payload(request) or {}
        for field in ["title", "category", "price", "description", "image", "is_active"]:
            if field in payload:
                setattr(product, field, payload[field])
        product.save()
        return _response({"id": product.id, "is_active": product.is_active})
    return _response({"error": "method not allowed"}, status=405)


@csrf_exempt
def orders(request):
    if request.method == "OPTIONS":
        response = _response({}, status=204)
        response["Access-Control-Allow-Methods"] = "GET, POST, PATCH, OPTIONS"
        response["Access-Control-Allow-Headers"] = "Content-Type, X-Auth-Token"
        return response
    if request.method == "GET":
        account = _account(request)
        if not account:
            return _response({"error": "login required"}, status=401)
        queryset = Order.objects.order_by("-created_at") if account.is_admin else Order.objects.filter(account=account).order_by("-created_at")
        data = list(queryset.values("id", "customer_name", "customer_email", "customer_phone", "total", "status", "payment_method", "delivery_address", "latitude", "longitude", "items", "created_at"))
        return _response(data)
    if request.method != "POST":
        return _response({"error": "method not allowed"}, status=405)
    try:
        payload = json.loads(request.body or "{}")
        account = _account(request)
        if not account:
            return _response({"error": "login required"}, status=401)
        required = ["customer_name", "customer_email", "total", "items"]
        if any(field not in payload for field in required):
            return _response({"error": "customer_name, customer_email, total and items are required"}, status=400)
        submitted_phone = payload.get("customer_phone", account.phone if not account.is_admin else "")
        normalized_phone = normalize_phone_number(submitted_phone)
        order = Order.objects.create(
            account=account if not account.is_admin else None,
            customer_name=payload["customer_name"],
            customer_email=payload["customer_email"],
            customer_phone=normalized_phone,
            total=payload["total"],
            payment_method=payload.get("payment_method", ""),
            delivery_address=payload.get("delivery_address", ""),
            items=payload["items"],
        )
        sms_sent = send_order_confirmation_sms(order)
        email_sent = send_order_confirmation_email(order)
        response_payload = {
            "success": True,
            "message": "Order placed successfully",
            "order_id": order.id,
            "id": order.id,
            "status": order.status,
            "sms_sent": sms_sent,
            "sms_message": "Confirmation SMS sent" if sms_sent else "Order created but confirmation SMS failed",
            "email_sent": email_sent,
            "email_message": "Confirmation email sent" if email_sent else "Order created but confirmation email failed",
            "customer_email": order.customer_email,
        }
        return _response(response_payload, status=201)
    except (TypeError, ValueError, json.JSONDecodeError):
        return _response({"error": "invalid JSON payload"}, status=400)


@csrf_exempt
def order_detail(request, order_id):
    if request.method == "OPTIONS":
        return _response({}, status=204)
    account = _account(request)
    if not account:
        return _response({"error": "login required"}, status=401)
    order = Order.objects.filter(id=order_id).first()
    if not order or (not account.is_admin and order.account_id != account.id):
        return _response({"error": "order not found"}, status=404)
    if request.method == "GET":
        return _response({"id": order.id, "status": order.status, "latitude": order.latitude, "longitude": order.longitude, "customer_name": order.customer_name, "total": order.total})
    if request.method == "PATCH":
        payload = _payload(request) or {}
        requested_status = str(payload.get("status", "")).strip().lower()
        status_aliases = {
            "pending": "placed",
            "confirmed": "processing",
            "in_progress": "processing",
            "out-for-delivery": "out_for_delivery",
            "out_for_delivery": "out_for_delivery",
            "shipped": "shipped",
            "delivered": "delivered",
            "cancelled": "cancelled",
        }
        requested_status = status_aliases.get(requested_status, requested_status)
        if account.is_admin:
            allowed = {"placed", "processing", "shipped", "out_for_delivery", "delivered", "cancelled"}
        else:
            allowed = {"cancelled"} if order.status in {"placed", "processing"} else set()
        if requested_status not in allowed:
            return _response({"error": "invalid status"}, status=400)
        order.status = requested_status
        order.save(update_fields=["status"])
        sms_sent = send_order_status_sms(order)
        return _response({"id": order.id, "status": order.status, "sms_sent": sms_sent, "sms_message": "SMS request accepted by Twilio" if sms_sent else "Order status updated but SMS request failed"})
    return _response({"error": "method not allowed"}, status=405)


@csrf_exempt
def order_location(request, order_id):
    if request.method == "OPTIONS":
        return _response({}, status=204)
    account = _account(request)
    if not account:
        return _response({"error": "login required or order not found"}, status=401)
    order = Order.objects.filter(id=order_id).first()
    if not order or (not account.is_admin and order.account_id != account.id):
        return _response({"error": "order not found"}, status=404)
    if request.method == "POST":
        payload = _payload(request) or {}
        try:
            latitude = float(payload["latitude"])
            longitude = float(payload["longitude"])
        except (KeyError, TypeError, ValueError):
            return _response({"error": "latitude and longitude are required"}, status=400)
        if (
            not math.isfinite(latitude)
            or not math.isfinite(longitude)
            or not -90 <= latitude <= 90
            or not -180 <= longitude <= 180
        ):
            return _response({"error": "latitude or longitude is out of range"}, status=400)
        order.latitude, order.longitude = latitude, longitude
        order.save(update_fields=["latitude", "longitude"])
    return _response({"order_id": order.id, "latitude": order.latitude, "longitude": order.longitude})