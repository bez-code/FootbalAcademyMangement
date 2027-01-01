from datetime import timedelta
from django.utils import timezone
from .models import Club, TrainingSession


def reserve(team, coach, venue, starts, minutes, exclude=None):
    Club.objects.select_for_update().get(pk=team.branch.club_id)
    if any(a + timedelta(minutes=minutes) > b for a, b in zip(starts, starts[1:])):
        raise ValueError("مدت تمرین تا نوبت بعدی ادامه دارد. مدت جلسه را کوتاه کنید.")
    existing = TrainingSession.objects.filter(
        team__branch__club_id=team.branch.club_id,
        starts_at__lt=starts[-1] + timedelta(minutes=minutes)
    ).exclude(pk=exclude).order_by("starts_at")
    for row in existing:
        reason = ("تیم" if row.team_id == team.pk else "مربی" if row.coach_id == coach.pk
                  else "زمین" if venue and venue.casefold() == row.venue.casefold() else None)
        if not reason or row.starts_at + timedelta(minutes=row.duration_minutes) <= starts[0]:
            continue
        for index, start in enumerate(starts):
            if start >= row.starts_at + timedelta(minutes=row.duration_minutes):
                break
            if start + timedelta(minutes=minutes) > row.starts_at:
                when = timezone.localtime(start).strftime("%Y-%m-%d %H:%M")
                raise ValueError(f"تداخل {reason} در نوبت {index+1} ({when} تهران، میلادی). زمان یا {reason} را تغییر دهید. تغییری ثبت نشد.")
