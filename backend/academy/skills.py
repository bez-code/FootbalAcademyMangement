"""Private skill definitions and season series. Keep unpublished observations out of family responses."""

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .access import authorize, scope
from .family import child
from .models import PlayerEvaluation, ProgressReport, SkillTest, Team
from .progress import SCORE_FIELDS


class Definition(serializers.ModelSerializer):
    key = serializers.SerializerMethodField()

    class Meta:
        model = SkillTest
        fields = ["key", "label", "unit", "lower", "minimum", "maximum", "protocol"]

    def get_key(self, obj):
        return f"custom_{obj.pk}"

    def validate(self, attrs):
        if attrs["maximum"] <= attrs.get("minimum", 0):
            raise serializers.ValidationError("حد بالا باید از حد پایین بیشتر باشد.")
        return attrs


def published_tests(player, keys):
    if not keys:
        return []
    return [d for d in Definition(SkillTest.objects.filter(club=player.club), many=True).data if d["key"] in keys]


@api_view(["GET", "POST"])
def definitions(request):
    authorize(request, "progress-reports")
    if not request.club_id:
        raise PermissionDenied()
    if request.method == "POST":
        if request.access and request.access.role != "manager":
            raise PermissionDenied()
        form = Definition(data=request.data)
        form.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                form.save(club_id=request.club_id)
        except IntegrityError:
            raise serializers.ValidationError({"detail": "این نام آزمون قبلاً ثبت شده است."})
        return Response(form.data, status=201)
    return Response(Definition(SkillTest.objects.filter(club_id=request.club_id).order_by("pk"), many=True).data)


@api_view(["GET"])
def profile(request, player_id, family=False):
    authorize(request, "family" if family else "progress-reports")
    player = child(request, player_id)
    teams = scope(request, Team.objects.filter(branch__club=player.club, season__club=player.club,
                  memberships__player=player)).select_related("season").distinct().order_by("-season__start_date", "pk")
    groups = {}
    for team in teams:
        groups[team.pk] = dict(team=team.name, season=team.season.name, start=team.season.start_date,
                               end=team.season.end_date, samples=[], records=[])
    if not family:
        from .models import Attendance
        for group in groups.values():
            group["attendance"] = []
        for row in Attendance.objects.filter(player=player, session__team_id__in=groups.keys()).select_related("session").order_by("-session__starts_at"):
            group = groups[row.session.team_id]
            day = timezone.localdate(row.session.starts_at)
            if group["start"] <= day <= group["end"]:
                group["attendance"].append(dict(day=day, title=row.session.title, status=row.status))
        rows = scope(request, PlayerEvaluation.objects.filter(player=player)).filter(
            session__team_id__in=list(groups)).select_related("session").order_by("session__starts_at", "pk")
        for row in rows:
            group = groups[row.session.team_id]
            day = timezone.localdate(row.session.starts_at)
            if group["start"] <= day <= group["end"]:
                group["samples"].append(dict(day=day, values=[getattr(row, k) for k in SCORE_FIELDS]))

    published = scope(request, ProgressReport.objects.filter(player=player, status="published"))
    available = set()
    for report in published.order_by("period_end", "pk"):
        if report.team_id is None:
            group = groups.setdefault(None, dict(team="کل باشگاه", season="همه دوره‌ها", samples=[], records=[]))
        elif report.team_id in groups:
            group = groups[report.team_id]
            if not group["start"] <= report.period_end <= group["end"]:
                continue
        else:
            continue
        scores = [report.metrics.get("scores", {}).get(k) for k in SCORE_FIELDS]
        if (family or report.team_id is None) and all(v is not None for v in scores):
            group["samples"].append(dict(day=report.period_end, values=scores))
        values = {k:v for k,v in report.development.items() if isinstance(v, (int, float))}
        if values:
            group["records"].append(dict(day=report.period_end, values=values))
            available.update(values)
    result = Response(dict(name=player.full_name, groups=list(groups.values()), tests=published_tests(player, available)))
    result["Cache-Control"] = "private, no-store"
    return result
