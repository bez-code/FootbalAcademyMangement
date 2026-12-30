"""Passwordless login and explicit mobile enrollment for password accounts."""
import json
import re
import secrets
from datetime import timedelta
from urllib.request import build_opener, HTTPRedirectHandler, Request

from django.conf import settings
from django.contrib.auth import login
from django.contrib.auth.hashers import make_password, check_password
from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from .models import MobileChallenge, MobileIdentity


class RequestLimit(SimpleRateThrottle):
    rate = "15/min"
    scope = "mobile"

    def get_cache_key(self, request, view):
        return "otp-ip:" + request.META.get("REMOTE_ADDR", "unknown")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def normalize(value):
    phone = str(value).strip().translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
    phone = re.sub(r"[ -]", "", phone)
    phone = re.sub(r"^(?:\+98|0098)", "0", phone)
    return phone if re.fullmatch(r"09[0-9]{9}", phone) else None


def deliver(phone, code):
    if settings.OTP_MODE == "console" and settings.DEBUG:
        print(f"LOCAL OTP ***{phone[-4:]} {code}", flush=True)
        return
    if (settings.OTP_MODE != "gateway" or not settings.OTP_GATEWAY.startswith("https://")
            or not settings.OTP_TOKEN):
        raise OSError("SMS unavailable")
    req = Request(settings.OTP_GATEWAY, json.dumps({"phone": phone, "code": code}).encode(),
                  {"Content-Type": "application/json", "Authorization": "Bearer " + settings.OTP_TOKEN})
    with build_opener(NoRedirect()).open(req, timeout=6) as result:
        if not 200 <= result.status < 300:
            raise OSError("SMS rejected")


def error(message, status=400):
    return Response({"detail": message}, status=status)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([RequestLimit])
def request_code(request):
    SessionAuthentication().enforce_csrf(request)
    phone = normalize(request.data.get("phone"))
    if not phone:
        return error("شماره همراه ایران را وارد کنید.")
    target = request.user if request.user.is_authenticated else None
    if target and (not target.check_password(request.data.get("password", "")) or
                   MobileIdentity.objects.filter(user=target).exists()):
        return error("رمز را بررسی کنید. هر حساب فقط یک شماره می‌پذیرد.")
    now = timezone.now()
    code = f"{secrets.randbelow(1000000):06d}"
    limited = error("کمی صبر کنید و دوباره درخواست دهید.", 429)
    with transaction.atomic():
        row, created = MobileChallenge.objects.select_for_update().get_or_create(
            phone=phone, defaults=dict(requested=now, window=now, expires=now, digest=""))
        if not created:
            if row.requested > now - timedelta(seconds=60):
                return limited
            if row.window <= now - timedelta(hours=1):
                row.window, row.sends = now, 0
            if row.sends >= 5:
                return limited
            row.sends += 1
        row.target = target
        row.requested, row.expires = now, now + timedelta(minutes=2)
        row.attempts, row.digest = 0, make_password(code)
        row.save()
    try:
        deliver(phone, code)
    except (OSError, ValueError):
        MobileChallenge.objects.filter(pk=phone, digest=row.digest).update(digest="")
        return error("ارسال کد در دسترس نیست. از ورود با رمز استفاده کنید.", 503)
    return Response({"local": settings.OTP_MODE == "console", "expires_in": 120})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([RequestLimit])
def verify_code(request):
    SessionAuthentication().enforce_csrf(request)
    phone = normalize(request.data.get("phone"))
    code = str(request.data.get("code", "")).strip()
    invalid = error("کد نامعتبر یا منقضی شده است.")
    if not phone or not re.fullmatch(r"\d{6}", code):
        return invalid
    code = ''.join(str(int(c)) for c in code)
    try:
        with transaction.atomic():
            row = MobileChallenge.objects.select_for_update().filter(pk=phone).first()
            if (not row or not row.digest or row.expires <= timezone.now()
                    or row.attempts >= 5 or row.target_id != request.user.pk):
                return invalid
            if not check_password(code, row.digest):
                row.attempts += 1
                row.save(update_fields=["attempts"])
                return invalid
            row.digest = ""
            row.save(update_fields=["digest"])
            identity = MobileIdentity.objects.select_related("user").filter(phone=phone).first()
            if row.target_id:
                if identity or MobileIdentity.objects.filter(user=request.user).exists():
                    return error("این شماره یا حساب قبلاً متصل شده است.")
                MobileIdentity.objects.create(user=request.user, phone=phone)
                return Response({"linked": True})
            if identity:
                user = identity.user
                if not user.is_active:
                    return invalid
            else:
                user = User.objects.create_user("mobile-" + secrets.token_hex(8))
                MobileIdentity.objects.create(user=user, phone=phone)
    except IntegrityError:
        return invalid
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    return Response({"verified": True})
