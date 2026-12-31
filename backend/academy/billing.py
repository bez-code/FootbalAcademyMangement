"""Generate invoices only for explicitly configured team rules."""
from collections import defaultdict
from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from persiantools.jdatetime import JalaliDate

from .finance import charge_window, record_payment, FinanceError
from .models import Attendance, BillingRule, FeePlan, Invoice, Payment, Team, Player


def periods(start, end, today):
    while start <= min(end, today):
        j = JalaliDate(start)
        following = JalaliDate(j.year + int(j.month == 12), j.month % 12 + 1, 1).to_gregorian()
        yield start, min(end, following - timedelta(days=1))
        start = following


@transaction.atomic
def define_rule(**data):
    team, plan = data["team"], data["plan"]
    player = data.get("player")
    start, end = data["start"], data["end"]
    Team.objects.select_for_update().get(pk=team.pk)
    if team.branch.club_id != plan.club_id or (player and player.club_id != plan.club_id):
        raise FinanceError("تیم و بازیکن باید متعلق به باشگاه الگو باشند.")
    if not 1900 <= start.year <= end.year <= 2200 or start > end or (end-start).days > 1096:
        raise FinanceError("بازه معتبر تا سه سال انتخاب کنید.")
    if player and not team.memberships.filter(Q(end_date=None) | Q(end_date__gte=start),
                                             player=player, start_date__lte=end).exists():
        raise FinanceError("بازیکن در بازه انتخابی عضو تیم نیست.")
    if data["cycle_days"] and plan.kind != "custom":
        raise FinanceError("فاصله صدور دلخواه فقط برای نوع توافقی است.")
    if data["discount"] > plan.unit_amount or (data["discount"] and data["percent"]):
        raise FinanceError("یک نوع تخفیف تا سقف شهریه انتخاب کنید.")
    overlaps = BillingRule.objects.filter(team=team, plan=plan, active=True, start__lte=end, end__gte=start)
    if player:
        overlaps = overlaps.filter(Q(player=player) | Q(player=None))
    if overlaps.exists():
        raise FinanceError("این الگو برای همین مخاطب و بازه فعال است.")
    return BillingRule.objects.create(**data)


def charges(rule, membership, today, attendance):
    start = max(membership.start_date, rule.start)
    end = min(membership.end_date or rule.end, rule.end)
    if start > min(today, end):
        return
    kind = rule.plan.kind
    if kind == FeePlan.Kind.MONTHLY:
        for first, last in periods(start, end, today):
            yield first, last, str(first), "ماهانه"
    elif kind == "custom" and rule.cycle_days:
        while start <= min(today, end):
            following = start + timedelta(days=rule.cycle_days)
            yield start, min(end, following-timedelta(days=1)), str(start), "دوره توافقی"
            start = following
    elif kind in ("course", "custom"):
        yield start, end, "once", "دوره ثابت"
    else:
        entries = ((day, pk, title) for day, pk, title in attendance if start <= day <= end)
        size = rule.plan.sessions_per_package if kind == "sessions" else 1
        for n, (day, session_id, title) in enumerate(entries):
            if n % size:
                continue
            if kind == "sessions":
                yield day, day, f"pack-{n//size}", f"بسته {size} جلسه‌ای شماره {n//size+1}"
            else:
                yield day, day, f"session-{session_id}", f"جلسه {session_id} · {title}"


@transaction.atomic
def issue(rule_id):
    rule = BillingRule.objects.select_for_update().get(pk=rule_id)
    if not rule.active:
        return 0
    today = timezone.localdate()
    if rule.team.branch.club_id != rule.plan.club_id:
        raise FinanceError("تیم و الگو متعلق به یک باشگاه نیستند.")
    members = rule.team.memberships.filter(player__club_id=rule.plan.club_id,
        start_date__lte=min(today, rule.end)).filter(Q(end_date=None) | Q(end_date__gte=rule.start))
    if rule.player_id:
        members = members.filter(player_id=rule.player_id)
    members = list(members.order_by("player_id"))
    ids = [m.player_id for m in members]
    if not ids:
        return 0
    # Match the manual invoice lock, in stable order across overlapping teams.
    list(Player.objects.select_for_update().filter(pk__in=ids).order_by("pk").values_list("pk", flat=True))
    per_session = rule.plan.kind in ("sessions", "attendance")
    attendance = defaultdict(list)
    if per_session:
        entries = Attendance.objects.filter(
            player_id__in=ids, session__team=rule.team, status__in=["present", "late"],
            session__starts_at__date__range=(rule.start, rule.end), session__starts_at__lte=timezone.now()
        ).order_by("session__starts_at", "session_id").values_list(
            "player_id", "session__starts_at", "session_id", "session__title")
        for player, stamp, pk, title in entries:
            attendance[player].append((timezone.localdate(stamp), pk, title))

    existing = Invoice.objects.filter(player_id__in=ids, plan=rule.plan).filter(
        Q(team=rule.team) | Q(team=None))
    invoiced_periods = defaultdict(list)
    issued = set()
    for pid, first, last, key, start, end in existing.values_list(
            "player_id", "period_start", "period_end", "billing_key", "rule__start", "rule__end"):
        if not key or not per_session:
            invoiced_periods[pid].append((first, last))
        if key and (per_session or key.startswith(f"{rule.pk}:")) and (rule.plan.kind != "sessions" or (start <= rule.end and end >= rule.start)):
            issued.add((pid, key.split(":", 2)[2]))

    discount = rule.discount or rule.plan.unit_amount * rule.percent // 100
    if not 0 <= discount <= rule.plan.unit_amount or not 1 <= rule.installments <= 36 or not 1 <= rule.interval <= 365:
        raise FinanceError("تخفیف یا اقساط برنامه معتبر نیست.")
    pending = []
    for membership in members:
        pid = membership.player_id
        for first, last, token, label in charges(rule, membership, today, attendance[pid]):
            if (pid, token) in issued:
                continue
            lower, upper = charge_window(rule.plan, first, last)
            if any(a <= upper and b >= lower for a, b in invoiced_periods[pid]):
                continue
            pending.append(Invoice(player_id=pid, plan=rule.plan, team=rule.team, rule=rule,
                period_start=first, period_end=last, billing_key=f"{rule.pk}:{pid}:{token}",
                unit_amount=rule.plan.unit_amount, discount=discount, installments=rule.installments,
                interval=rule.interval, due_on=first, description=label))
    Invoice.objects.bulk_create(pending, batch_size=500)
    return len(pending)


@transaction.atomic
def reverse(payment, user, reason, amount=None, paid_on=None, reference=None):
    invoice = Invoice.objects.select_for_update().get(pk=payment.invoice_id)
    original = Payment.objects.select_for_update().get(pk=payment.pk)
    if original.reversed_at:
        raise FinanceError("این پرداخت قبلاً برگشت خورده است.")
    original.reversed_at = timezone.now()
    original.reversed_by = user
    original.reason = reason
    original.save(update_fields=["reversed_at", "reversed_by", "reason"])
    if amount is not None:
        replacement = record_payment(invoice_id=invoice.pk, amount=amount,
                                     paid_on=paid_on or original.paid_on,
                                     reference=original.reference if reference is None else reference)
        replacement.replaces = original
        replacement.save(update_fields=["replaces"])
        return replacement.pk
    return None
