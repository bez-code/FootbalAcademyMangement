from django.db import transaction
from django.db.models import Q, Sum, F, Max
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers as s
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .access import authorize, scope
from .family import child
from .models import Drill, DrillBlock, Membership, ProgressReport, TrainingSession


class Marker(s.Serializer):
    id = s.IntegerField(min_value=1, max_value=1000000)
    kind = s.ChoiceField("red blue keeper cone ball goal pass run shot zone".split())
    x = s.IntegerField(min_value=0, max_value=600)
    y = s.IntegerField(min_value=0, max_value=340)
    ex = s.IntegerField(min_value=0, max_value=600)
    ey = s.IntegerField(min_value=0, max_value=340)


class Design(s.Serializer):
    title = s.CharField(max_length=100)
    level = s.CharField(max_length=30)
    skill = s.CharField(max_length=40)
    category = s.CharField(max_length=40)
    age = s.CharField(max_length=30)
    area = s.CharField(max_length=40)
    intensity = s.CharField(max_length=30)
    players = s.IntegerField(min_value=1, max_value=99)
    minutes = s.IntegerField(min_value=1, max_value=240)
    steps = s.CharField(max_length=1500)
    tips = s.CharField(max_length=800)
    frames = s.ListField(child=s.ListField(child=Marker(), min_length=1, max_length=64),
                         min_length=1, max_length=16)

    def validate_frames(self, frames):
        for frame in frames:
            if len({m["id"] for m in frame}) != len(frame):
                raise s.ValidationError("شناسه تکراری")
        return frames


class Block(s.Serializer):
    session = s.IntegerField(min_value=1)
    drill = s.IntegerField(min_value=1)
    phase = s.IntegerField(min_value=0, max_value=2)
    minutes = s.IntegerField(min_value=1, max_value=240)
    report = s.IntegerField(min_value=1, allow_null=True)
    shared = s.BooleanField(default=False)


def staff(request):
    authorize(request, "progress-reports")
    if not request.club_id:
        raise PermissionDenied()


@api_view(["GET", "POST"])
def library(request):
    staff(request)
    if request.method == "POST":
        data = Design(data=request.data)
        data.is_valid(raise_exception=True)
        drill = Drill.objects.create(club_id=request.club_id, author=request.user, design=data.validated_data)
        return Response(dict(id=drill.pk, **drill.design), status=201)
    return Response([dict(id=d.pk, **d.design) for d in
                     Drill.objects.filter(club_id=request.club_id).order_by("-pk")])


def member(player, session):
    day = timezone.localdate(session.starts_at)
    return Membership.objects.filter(player=player, team=session.team_id, start_date__lte=day).filter(
        Q(end_date=None) | Q(end_date__gte=day)).exists()


@api_view(["GET", "POST", "DELETE"])
@transaction.atomic
def plan(request, pk=None, player_id=None):
    if player_id is not None:
        authorize(request, "family")
        player = child(request, player_id)
        blocks = DrillBlock.objects.annotate(day=TruncDate("session__starts_at")).filter(
            Q(session__team__memberships__end_date=None) | Q(session__team__memberships__end_date__gte=F("day")),
            session__team__memberships__start_date__lte=F("day"), shared=True, drill__club_id=player.club_id,
            session__team__branch__club_id=player.club_id, session__team__memberships__player=player
        ).filter(Q(report=None) | Q(report__player=player, report__status="published", report__team_id=F("session__team_id")))
    else:
        staff(request)
        sessions = scope(request, TrainingSession.objects.filter(team__branch__club_id=request.club_id))
        blocks = DrillBlock.objects.filter(session__in=sessions, drill__club_id=request.club_id)
        if request.method == "DELETE":
            get_object_or_404(blocks, pk=pk).delete()
            return Response(status=204)
        if request.method == "POST":
            data = Block(data=request.data)
            data.is_valid(raise_exception=True)
            values = data.validated_data
            session = get_object_or_404(sessions.select_for_update(), pk=values.pop("session"))
            drill = get_object_or_404(Drill, club_id=request.club_id, pk=values.pop("drill"))
            report_id = values.pop("report")
            report = None
            if report_id:
                report = get_object_or_404(scope(request, ProgressReport.objects.all()),
                    pk=report_id, team=session.team, status="published", player__club_id=request.club_id)
                if not report.development.get("goal") or not member(report.player, session):
                    raise s.ValidationError("هدف یا عضویت بازیکن معتبر نیست.")
            used = blocks.filter(session=session).aggregate(total=Sum("minutes"))["total"] or 0
            if used + values["minutes"] > session.duration_minutes:
                raise s.ValidationError("زمان باقی‌مانده کافی نیست.")
            last = blocks.filter(session=session).aggregate(last=Max("position"))["last"] or 0
            block = DrillBlock.objects.create(session=session, drill=drill, report=report, position=last+1, **values)
            return Response({"id": block.pk}, status=201)
    result = []
    for b in blocks.select_related("session", "drill", "report").order_by("-session__starts_at", "phase", F("position").asc(), "pk"):
        result.append(dict(id=b.pk, session=b.session_id, title=b.session.title, starts=b.session.starts_at,
            design=b.drill.design, minutes=b.minutes, phase=b.phase, shared=b.shared,
            criterion=b.report.development.get("criterion", "") if b.report else "",
            report=b.report_id, goal=b.report.development.get("goal") if b.report else ""))
    return Response(result)


@api_view(["POST"])
@transaction.atomic
def visibility(request, session_id):
    """Only change the exact blocks reviewed by the coach, never unseen additions."""
    staff(request)
    session = get_object_or_404(scope(request, TrainingSession.objects.filter(
        team__branch__club_id=request.club_id)).select_for_update(), pk=session_id)
    ids = s.ListField(child=s.IntegerField(min_value=1), allow_empty=False,
                      max_length=500).run_validation(request.data.get("blocks"))
    shared = s.BooleanField().run_validation(request.data.get("shared"))
    changed = DrillBlock.objects.filter(session=session, drill__club_id=request.club_id,
                                        pk__in=ids).update(shared=shared)
    if changed != len(set(ids)):
        raise s.ValidationError("برنامه تغییر کرده است. دوباره بررسی کنید.")
    return Response({"changed": changed})
