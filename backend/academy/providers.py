"""Opt-in transactional delivery. A positive response means accepted, not read."""
import json
import os
from urllib.request import Request, urlopen
from django.core.mail import EmailMessage, get_connection
from .models import Player


def email(*, player_id, club_id, title, body, idempotency_key):
    address = Player.objects.get(pk=player_id, club_id=club_id).guardian_email
    if not address:
        return False
    connection = get_connection("django.core.mail.backends.smtp.EmailBackend",
                                host=os.environ["SMTP_HOST"], port=int(os.getenv("SMTP_PORT", "587")),
                                username=os.environ["SMTP_USERNAME"], password=os.environ["SMTP_PASSWORD"],
                                use_tls=True, timeout=10)
    return EmailMessage(title, body, os.environ["SMTP_FROM"], [address], connection=connection,
                        headers={"X-Notification-ID": idempotency_key}).send() == 1


def sms(*, player_id, club_id, title, body, idempotency_key):
    number = Player.objects.get(pk=player_id, club_id=club_id).guardian_phone
    url = os.environ["SMS_GATEWAY_URL"]
    if not number or not url.startswith("https://"):
        return False
    request = Request(url, json.dumps({"to": number, "text": title+"\n"+body}).encode(),
                      headers={"Authorization": "Bearer "+os.environ["SMS_GATEWAY_TOKEN"],
                               "Idempotency-Key": idempotency_key, "Content-Type": "application/json"})
    with urlopen(request, timeout=10) as response:
        return json.load(response).get("accepted") is True
