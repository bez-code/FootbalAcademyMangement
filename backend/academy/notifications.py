"""Internal delivery and external queue management."""
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from .models import Membership, NotificationBatch, NotificationMessage


class NotificationError(ValueError):
    pass


def audience_ids(club, teams):
    if not teams or any(t.branch.club_id != club.id for t in teams):
        raise NotificationError("تیم‌ها باید متعلق به باشگاه انتخابی باشند.")
    today = timezone.localdate()
    return list(Membership.objects.filter(
        team__in=teams, player__club=club, start_date__lte=today
    ).filter(Q(end_date__isnull=True) | Q(end_date__gte=today)).values_list("player_id", flat=True).distinct())


@transaction.atomic
def queue_batch(*, club, teams, channel, title, body, request_id=None):
    if channel not in NotificationBatch.Channel.values:
        raise NotificationError("کانال معتبر نیست.")
    if not title.strip() or not body.strip():
        raise NotificationError("عنوان و متن پیام را وارد کنید.")
    players = audience_ids(club, teams)
    if not players:
        raise NotificationError("در تیم‌های انتخابی بازیکن با عضویت فعال وجود ندارد.")
    fields = dict(club=club, channel=channel, title=title, body=body)
    if request_id:
        batch, created = NotificationBatch.objects.get_or_create(request_id=request_id, defaults=fields)
        if not created:
            if (any(getattr(batch, k) != v for k, v in fields.items())
                    or set(batch.teams.all()) != set(teams)):
                raise NotificationError("شناسه تکراری با اطلاعات متفاوت است.")
            return batch
    else:
        batch = NotificationBatch.objects.create(**fields)
    batch.teams.set(teams)
    messages = [NotificationMessage(batch=batch, player_id=p) for p in players]
    if channel == NotificationBatch.Channel.INTERNAL:
        from .inbox import deliver
        linked = deliver(club.pk, players, f"batch:{batch.pk}", title, body, batch=batch)
        for message in messages:
            message.status = "delivered" if message.player_id in linked else "unlinked"
            message.processed_at = timezone.now()
    NotificationMessage.objects.bulk_create(messages)
    return batch


@transaction.atomic
def simulate_batch(batch_id):
    batch = NotificationBatch.objects.select_for_update().get(pk=batch_id)
    batch.messages.filter(status=NotificationMessage.Status.QUEUED).update(
        status=NotificationMessage.Status.SIMULATED, processed_at=timezone.now())
    return batch
