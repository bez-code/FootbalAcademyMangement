"""Family dashboard and explicit read confirmations."""
from datetime import timedelta

from django.db.models import F, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .access import authorize, scope
from .feed import family_feed, visible_posts
from .models import FeedRead, Attendance, Invoice, Player, ProgressReport, TrainingSession
from .serializers import ProgressReportSerializer


def child(request, player_id):
    players = scope(request, Player.objects.all())
    if request.access and request.access.role == "family":
        players = players.filter(pk__in=request.access.children.all())
    return get_object_or_404(players, pk=player_id)


@api_view(["POST"])
def mark_read(request, player_id, post_id):
    authorize(request, "feed-read")
    if not request.access or request.access.role != "family":
        raise PermissionDenied()
    player = child(request, player_id)
    post = get_object_or_404(visible_posts(player), pk=post_id)
    receipt, _ = FeedRead.objects.get_or_create(post=post, player=player, user=request.user)
    return Response({"read_at": receipt.read_at})


@api_view(["GET"])
def child_dashboard(request, player_id):
    authorize(request, "family")
    player = child(request, player_id)
    now = timezone.now()
    # Both membership boundaries are inclusive in the academy's Tehran time zone.
    sessions = TrainingSession.objects.filter(
        Q(team__memberships__end_date__isnull=True) |
        Q(team__memberships__end_date__gte=F("starts_at__date")),
        team__memberships__player=player,
        team__memberships__start_date__lte=F("starts_at__date"),
        team__branch__club_id=player.club_id,
    ).select_related("team__branch", "coach").order_by("starts_at", "id")
    statuses = dict(Attendance.objects.filter(player=player).values_list("session_id", "status"))
    replies = {(sid,version):answer for sid,version,answer in player.practicereply_set.values_list(
        "session_id","version","attending")}
    schedule, history = [], []
    for session in sessions:
        item = dict(id=session.id, title=session.title, team=session.team.name,
                    branch=session.team.branch.name, coach=session.coach.name,
                    starts_at=session.starts_at, minutes=session.duration_minutes)
        if session.starts_at + timedelta(minutes=session.duration_minutes) > now:
            item.update(version=session.schedule_version, attending=replies.get((session.pk,session.schedule_version)),
                        open=session.starts_at > now and session.pk not in statuses)
            schedule.append(item)
        else:
            history.append({**item, "status": statuses.get(session.pk, "unknown")})

    invoices = Invoice.objects.filter(player=player).select_related("plan").annotate(
        _paid_amount=Sum("payments__amount", filter=Q(payments__reversed_at=None), default=0)).order_by("-period_start", "-id")
    fees = [dict(id=i.id, plan=i.plan.name, start=i.period_start, end=i.period_end,
                 schedule=i.schedule, total=i.total_amount, paid=i.paid_amount, balance=i.balance) for i in invoices]
    reports = ProgressReport.objects.filter(player=player, status=ProgressReport.Status.PUBLISHED
        ).select_related("team", "player").order_by("-period_end", "-id")
    from .skills import published_tests
    keys = {k for report in reports for k in report.development if k.startswith("custom_")}
    response = Response(dict(player=player.id, tests=published_tests(player, keys), feed=family_feed(player, request.user),
                             can_confirm=bool(request.access and request.access.role == "family"),
                             schedule=schedule, history=history[::-1], fees=fees,
                             balance=sum(i["balance"] for i in fees),
                             reports=ProgressReportSerializer(reports, many=True).data))
    response["Cache-Control"] = "private, no-store"
    return response
