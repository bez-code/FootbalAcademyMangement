"""Training attendance rules."""
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from .models import Attendance, AttendanceStatus, Membership, Player, TrainingSession


class TrainingError(ValueError):
    pass


def roster_ids(session):
    day = timezone.localtime(session.starts_at).date()
    members = Membership.objects.filter(team=session.team, player__club_id=session.team.branch.club_id, start_date__lte=day).filter(
        Q(end_date__isnull=True) | Q(end_date__gte=day)).values_list("player_id", flat=True)
    recorded = session.attendance.filter(player__club_id=session.team.branch.club_id).values_list("player_id", flat=True)
    return set(members) | set(recorded)


def attendance_roster(session):
    statuses = dict(session.attendance.values_list("player_id", "status"))
    players = Player.objects.filter(id__in=roster_ids(session)).order_by("full_name", "id")
    replies = dict(session.practicereply_set.filter(version=session.schedule_version).values_list("player_id","attending"))
    return [{**({"attending":replies[p.id]} if p.id in replies else {}), "player": p.id, "name": p.full_name, "status": statuses.get(p.id, "")} for p in players]


@transaction.atomic
def record_attendance(*, session_id, entries, coach_status=None):
    session = TrainingSession.objects.select_for_update().get(pk=session_id)
    allowed = roster_ids(session)
    seen = set()
    for entry in entries:
        player_id, status = entry["player"], entry["status"]
        if player_id not in allowed or player_id in seen:
            raise TrainingError("بازیکن در فهرست جلسه نیست یا تکرار شده است.")
        if status not in AttendanceStatus.values:
            raise TrainingError("وضعیت حضور معتبر نیست.")
        seen.add(player_id)
    if coach_status is not None and coach_status not in ["", *AttendanceStatus.values]:
        raise TrainingError("وضعیت حضور مربی معتبر نیست.")
    Attendance.objects.bulk_create(
        [Attendance(session=session, player_id=e["player"], status=e["status"]) for e in entries],
        update_conflicts=True, unique_fields=["session", "player"], update_fields=["status"],
    )
    if coach_status is not None:
        session.coach_status = coach_status
        session.save(update_fields=["coach_status"])
    return session
