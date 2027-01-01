"""Transactional internal delivery. No provider or network calls."""
from datetime import timedelta

from django.db import transaction
from django.db.models import Exists, OuterRef, Q, Sum, F
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied, NotFound
from rest_framework.response import Response

from .access import authorize
from .models import ClubAccess, InboxItem, Invoice, Membership, TrainingSession


def deliver(club_id, players, event, title, body, **source):
    links = ClubAccess.children.through.objects.filter(
        clubaccess__role="family", clubaccess__club_id=club_id,
        player__club_id=club_id, player_id__in=players,
    ).values_list("clubaccess_id", "player_id")
    items = [InboxItem(access_id=a, player_id=p, event=event, title=title, body=body, **source)
             for a, p in links]
    InboxItem.objects.bulk_create(items, ignore_conflicts=True)
    return {i.player_id for i in items}


def session_members(session, start):
    day = timezone.localdate(start)
    return Membership.objects.filter(
        Q(end_date__isnull=True) | Q(end_date__gte=day),
        team=session.team, start_date__lte=day,
    ).values_list("player_id", flat=True)


def session_notice(session, previous=None):
    if previous:
        InboxItem.objects.filter(session=session, retired=False).update(retired=True)
    current = set(session_members(session, session.starts_at))
    club = session.team.branch.club_id
    key = f"practice:{session.pk}:{session.schedule_version}"
    if not previous:
        current.difference_update(session.practicereply_set.filter(version=session.schedule_version).values_list("player_id",flat=True))
    if previous:
        former = set(session_members(session, previous)) - current
        deliver(club, former, key + ":removed", "لغو زمان قبلی تمرین", session.title)
        key += ":changed"
    deliver(club, current, key, "تغییر زمان تمرین" if previous else "یادآوری تمرین",
            session.title+" · حضور یا غیبت موجه را در برنامه تمرین اعلام کنید.", session=session)


@transaction.atomic
def reschedule(pk, start):
    from .models import Club
    from .scheduling import reserve
    Club.objects.select_for_update().get(pk=TrainingSession.objects.get(pk=pk).team.branch.club_id)
    session = TrainingSession.objects.select_for_update().get(pk=pk)
    now = timezone.now()
    if start <= now or session.starts_at <= now or session.attendance.exists() or session.coach_status:
        raise ValueError("فقط زمان جلسات آینده بدون حضور ثبت‌شده قابل تغییر است.")
    if session.starts_at != start:
        reserve(session.team, session.coach, session.venue, [start], session.duration_minutes, session.pk)
        previous = session.starts_at
        session.starts_at = start
        session.schedule_version += 1
        session.save(update_fields=["starts_at", "schedule_version"])
        session_notice(session, previous)
    return session


def reminders(hours=24):
    now = timezone.now()
    upcoming = TrainingSession.objects.filter(starts_at__gt=now, starts_at__lte=now + timedelta(hours=hours))
    for pk in upcoming.values_list("pk", flat=True).iterator():
        with transaction.atomic():
            session = upcoming.select_for_update().filter(pk=pk).first()
            if session:
                session_notice(session)
    today = timezone.localdate()
    week = today - timedelta(days=(today.weekday() + 2) % 7)
    families = ClubAccess.children.through.objects.filter(clubaccess__role="family")
    invoices = Invoice.objects.filter(
        Q(due_on__lte=today) | Q(due_on=None, period_start__lte=today),
        player_id__in=families.values("player_id")
    ).annotate(
        paid=Sum("payments__amount", filter=Q(payments__reversed_at=None), default=0)
    ).filter(paid__lt=F("quantity") * F("unit_amount") - F("discount"))
    for pk in invoices.values_list("pk", flat=True).iterator():
        with transaction.atomic():
            invoice = Invoice.objects.select_for_update().get(pk=pk)
            if any(row["balance"] and row["due"] <= today for row in invoice.schedule):
                invoice.inboxitem_set.filter(event=f"fee:{pk}:{week}", retired=True).update(
                    retired=False, read_at=None)
                deliver(invoice.player.club_id, [invoice.player_id], f"fee:{pk}:{week}",
                        "یادآوری مانده شهریه", invoice.plan.name, invoice=invoice)


def visible(request):
    authorize(request, "inbox")
    access = request.access
    if not access or access.role != "family":
        raise PermissionDenied()
    active = Membership.objects.filter(
        Q(end_date__isnull=True) | Q(end_date__gte=timezone.localdate()),
        player_id=OuterRef("player_id"), start_date__lte=timezone.localdate())
    session = Membership.objects.filter(
        Q(end_date__isnull=True) | Q(end_date__gte=OuterRef("session__starts_at__date")),
        player_id=OuterRef("player_id"), team_id=OuterRef("session__team_id"),
        start_date__lte=OuterRef("session__starts_at__date"))
    return InboxItem.objects.filter(
        Q(post=None) | (Q(post__status="published") & Exists(active.filter(team__feed_posts=OuterRef("post_id")))),
        Q(batch=None) | Exists(active.filter(team__notification_batches=OuterRef("batch_id"))),
        Q(session=None) | (Q(session__starts_at__gt=timezone.now()) & Exists(session)),
        access=access, player__club_id=request.club_id, player__in=access.children.all(), retired=False,
    )


@api_view(["GET"])
def inbox(request):
    items = visible(request).order_by("-created_at", "-pk")
    return Response(list(items.values("id", "player_id", "title", "body", "created_at", "read_at",
                                      name=F("player__full_name"), starts_at=F("session__starts_at"))),
                    headers={"Cache-Control": "private, no-store"})


@api_view(["POST"])
def read(request, pk):
    items = visible(request).filter(pk=pk)
    if not items.exists():
        raise NotFound()
    items.filter(read_at=None).update(read_at=timezone.now())
    return Response(status=204)
