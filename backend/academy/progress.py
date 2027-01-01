"""Player evaluation and published progress report rules."""
from datetime import date, timedelta
from django.db import transaction
from django.db.models import Avg, Count, Q
from django.utils import timezone
from .models import Attendance, AttendanceStatus, PlayerEvaluation, ProgressReport
from .training import roster_ids

SCORE_FIELDS = ("technical", "tactical", "physical", "teamwork")


class ProgressError(ValueError):
    pass


@transaction.atomic
def create_evaluation(*, session, player, feedback="", **scores):
    if player.pk not in roster_ids(session):
        raise ProgressError("بازیکن در فهرست جلسه نیست.")
    if any(not isinstance(scores.get(key), int) or not 1 <= scores[key] <= 5 for key in SCORE_FIELDS):
        raise ProgressError("امتیازها باید بین ۱ تا ۵ باشند.")
    if PlayerEvaluation.objects.filter(session=session, player=player).exists():
        raise ProgressError("ارزیابی این بازیکن برای جلسه قبلاً ثبت شده است.")
    return PlayerEvaluation.objects.create(session=session, player=player, feedback=feedback, **scores)


def report_metrics(player, start, end, team=None):
    metrics = _period_metrics(player, start, end, team)
    length = (end - start).days + 1
    if (start - date.min).days >= length:
        prior_start, prior_end = start - timedelta(days=length), start - timedelta(days=1)
        metrics["previous"] = dict(_period_metrics(player, prior_start, prior_end, team),
                                   start=prior_start.isoformat(), end=prior_end.isoformat())
    return metrics


def _period_metrics(player, start, end, team):
    evaluations = PlayerEvaluation.objects.filter(player=player, session__starts_at__date__range=(start, end))
    if team:
        evaluations = evaluations.filter(session__team=team)
    averages = evaluations.aggregate(**{key: Avg(key) for key in SCORE_FIELDS})
    attendance = Attendance.objects.filter(player=player, session__starts_at__date__range=(start, end))
    if team:
        attendance = attendance.filter(session__team=team)
    counts = dict(attendance.values("status").annotate(n=Count("id")).values_list("status", "n"))
    return {
        "evaluation_count": evaluations.count(),
        "scores": {key: round(value, 2) if value is not None else None for key, value in averages.items()},
        "attendance": {status: counts.get(status, 0) for status in AttendanceStatus.values},
    }


@transaction.atomic
def create_report(*, player, period_start, period_end, strengths="", next_steps="", team=None, author=None):
    if team and not player.memberships.filter(team=team, start_date__lte=period_end).filter(
            Q(end_date__isnull=True) | Q(end_date__gte=period_start)).exists():
        raise ProgressError("بازیکن در این بازه عضو تیم انتخابی نیست.")
    if period_end < period_start:
        raise ProgressError("پایان دوره پیش از شروع آن است.")
    return ProgressReport.objects.create(author=author, player=player, period_start=period_start, period_end=period_end,
        strengths=strengths, next_steps=next_steps, team=team, metrics=report_metrics(player, period_start, period_end, team))


@transaction.atomic
def publish_report(report_id):
    report = ProgressReport.objects.select_for_update().get(pk=report_id)
    if report.status == ProgressReport.Status.PUBLISHED:
        return report
    if not report.strengths.strip() or not report.next_steps.strip():
        raise ProgressError("برای انتشار، نقاط قوت و گام بعدی را تکمیل کنید.")
    report.status = ProgressReport.Status.PUBLISHED
    report.published_at = timezone.now()
    report.save(update_fields=["status", "published_at"])
    return report


@transaction.atomic
def update_draft(report_id, *, strengths, next_steps, development=None):
    report = ProgressReport.objects.select_for_update().get(pk=report_id)
    if report.status != ProgressReport.Status.DRAFT:
        raise ProgressError("گزارش منتشرشده قابل ویرایش نیست.")
    report.strengths = strengths
    report.next_steps = next_steps
    if development is not None:
        if development.get("review", "9999-12-31") < report.period_end.isoformat():
            raise ProgressError("زمان بازبینی نباید پیش از پایان دوره باشد.")
        report.development = development
    report.save(update_fields=["strengths", "next_steps", "development"])
    return report


@transaction.atomic
def refresh_draft_metrics(report_id):
    report = ProgressReport.objects.select_for_update().get(pk=report_id)
    if report.status != ProgressReport.Status.DRAFT:
        raise ProgressError("آمار گزارش منتشرشده قابل تغییر نیست.")
    report.metrics = report_metrics(report.player, report.period_start, report.period_end, report.team)
    report.save(update_fields=["metrics"])
    return report
