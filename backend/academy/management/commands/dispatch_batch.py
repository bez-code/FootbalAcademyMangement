"""Explicit opt-in dispatch of a single external batch via a configured adapter."""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone
from django.utils.module_loading import import_string

from academy.models import NotificationBatch


class Command(BaseCommand):
    help = "Dispatch a queued external batch once using a configured provider."

    def add_arguments(self, parser):
        parser.add_argument("batch_id", type=int)

    def handle(self, *args, **options):
        batch = NotificationBatch.objects.filter(pk=options["batch_id"]).first()
        if not batch or batch.channel not in ("email", "sms"):
            raise CommandError("Select an SMS or email batch.")
        path = settings.NOTIFICATION_PROVIDERS.get(batch.channel)
        if not path:
            raise CommandError("No provider configured. No messages claimed.")
        send = import_string(path)
        failures = 0
        for message in batch.messages.filter(status="queued"):
            # Claim before network I/O. Never automatically retry an ambiguous result.
            if not batch.messages.filter(pk=message.pk, status="queued").update(status="sending"):
                continue
            try:
                accepted = send(player_id=message.player_id, club_id=batch.club_id,
                                title=batch.title, body=batch.body,
                                idempotency_key=f"football-yar:{batch.channel}:{message.pk}")
            except Exception:
                accepted = False
            status = "sent" if accepted is True else "failed"
            failures += int(status == "failed")
            batch.messages.filter(pk=message.pk).update(status=status, processed_at=timezone.now())
        if failures:
            raise CommandError(f"{failures} message(s) need manual reconciliation.")
