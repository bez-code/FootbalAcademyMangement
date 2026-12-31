"""Generate invoices only for explicitly configured team rules."""
from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from persiantools.jdatetime import JalaliDate

from .finance import create_invoice, record_payment, FinanceError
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


def charges(rule, membership, today):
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
        entries = Attendance.objects.filter(
            player=membership.player, session__team=rule.team, status__in=["present", "late"],
            session__starts_at__date__range=(start, end), session__starts_at__lte=timezone.now()
        ).order_by("session__starts_at", "session_id").select_related("session")
        size = rule.plan.sessions_per_package if kind == "sessions" else 1
        for n, entry in enumerate(entries):
            if n % size:
                continue
            day = timezone.localdate(entry.session.starts_at)
            if kind == "sessions":
                yield day, day, f"pack-{n//size}", f"بسته {size} جلسه‌ای شماره {n//size+1}"
            else:
                yield day, day, f"session-{entry.session_id}", f"جلسه {entry.session_id} · {entry.session.title}"


@transaction.atomic
def issue(rule_id):
    rule = BillingRule.objects.select_for_update().get(pk=rule_id)
    if not rule.active:
        return 0
    today = timezone.localdate()
    members = rule.team.memberships.filter(player__club_id=rule.plan.club_id).select_related("player")
    if rule.player_id:
        members = members.filter(player_id=rule.player_id)
    discount = rule.discount or rule.plan.unit_amount * rule.percent // 100
    issued = set(rule.invoice_set.values_list("billing_key", flat=True))
    count = 0
    for membership in members.order_by("player_id"):
        for first, last, token, label in charges(rule, membership, today):
            key = f"{rule.pk}:{membership.player_id}:{token}"
            if key in issued:
                continue
            player = membership.player
            # Lock in the same order as manual creation and check earlier invoices.
            Player.objects.select_for_update().get(pk=player.pk)
            existing = Invoice.objects.filter(player=player, plan=rule.plan).filter(
                Q(team=rule.team) | Q(team=None))
            if rule.plan.kind in ("sessions", "attendance"):
                if existing.filter(rule=None, period_start__lte=first, period_end__gte=first).exists():
                    continue
                prior = existing.filter(billing_key__endswith=f":{token}", team=rule.team)
                if rule.plan.kind == "sessions":
                    prior = prior.filter(rule__start__lte=rule.end, rule__end__gte=rule.start)
                if prior.exists():
                    continue
            elif existing.filter(period_start__lte=last, period_end__gte=first).exists():
                continue
            create_invoice(player=player, plan=rule.plan, team=rule.team, period_start=first,
                           period_end=last, discount=discount, installments=rule.installments,
                           interval=rule.interval, due_on=first, description=label, rule=rule,
                           billing_key=key)
            count += 1
    return count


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
