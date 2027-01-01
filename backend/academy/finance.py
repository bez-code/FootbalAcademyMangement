"""Financial operations shared by the API and future interfaces."""
from datetime import timedelta

from persiantools.jdatetime import JalaliDate
from django.db import transaction
from django.db.models import Sum
from .models import Invoice, Payment


class FinanceError(ValueError):
    pass


def charge_window(plan, start, end):
    """A full-price monthly charge reserves the entire Jalali month."""
    if plan.kind != "monthly":
        return start, end
    first, last = JalaliDate(start), JalaliDate(end)
    following = JalaliDate(last.year + int(last.month == 12), last.month % 12 + 1, 1)
    return JalaliDate(first.year, first.month, 1).to_gregorian(), following.to_gregorian()-timedelta(days=1)


@transaction.atomic
def create_invoice(*, player, plan, period_start, period_end, quantity=1, discount=0, description="",
                   team=None, installments=1, interval=30, due_on=None, rule=None, billing_key=None):
    if player.club_id != plan.club_id:
        raise FinanceError("بازیکن و الگوی شهریه باید متعلق به یک باشگاه باشند.")
    from django.db.models import Q
    from .models import Player
    Player.objects.select_for_update().get(pk=player.pk)
    if team and (team.branch.club_id != player.club_id or not player.memberships.filter(
            Q(end_date=None) | Q(end_date__gte=period_start), team=team, start_date__lte=period_end).exists()):
        raise FinanceError("عضویت بازیکن در تیم این دوره معتبر نیست.")
    if not 1 <= installments <= 36 or not 1 <= interval <= 365:
        raise FinanceError("تعداد اقساط باید ۱ تا ۳۶ و فاصله ۱ تا ۳۶۵ روز باشد.")
    if period_end < period_start:
        raise FinanceError("پایان دوره پیش از شروع آن است.")
    if period_end.year > 9900 or (due_on or period_start).year > 9900:
        raise FinanceError("تاریخ خارج از محدوده است.")
    if not rule and plan.kind == "attendance":
        raise FinanceError("شهریه حضوری را از مسیر صدور خودکار ثبت کنید.")
    previous = Invoice.objects.filter(player=player, plan=plan)
    if team:
        previous = previous.filter(Q(team=team) | Q(team=None))
    if plan.kind == "monthly" and period_start.year < 1900:
        raise FinanceError("تاریخ شروع ماه معتبر نیست.")
    lower, upper = charge_window(plan, period_start, period_end)
    if not rule and previous.filter(period_start__lte=upper, period_end__gte=lower).exists():
        raise FinanceError("صورتحساب این دوره قبلاً ثبت شده است.")
    if quantity < 1:
        raise FinanceError("تعداد باید حداقل یک باشد.")
    if discount < 0 or discount > plan.unit_amount * quantity:
        raise FinanceError("تخفیف باید بین صفر و مبلغ کل باشد.")
    return Invoice.objects.create(
        player=player, plan=plan, period_start=period_start, period_end=period_end,
        team=team, installments=installments, interval=interval, due_on=due_on,
        rule=rule, billing_key=billing_key, quantity=quantity, unit_amount=plan.unit_amount, discount=discount, description=description)


@transaction.atomic
def record_payment(*, invoice_id, amount, paid_on, reference=""):
    # PostgreSQL serializes concurrent payments against the same invoice.
    invoice = Invoice.objects.select_for_update().get(pk=invoice_id)
    reference = reference.strip()
    if reference and invoice.payments.filter(reversed_at=None, reference=reference).exists():
        raise FinanceError("این شناسه رسید قبلاً برای این صورتحساب ثبت شده است.")
    paid = invoice.payments.filter(reversed_at=None).aggregate(total=Sum("amount"))["total"] or 0
    if amount <= 0:
        raise FinanceError("مبلغ پرداخت باید بیشتر از صفر باشد.")
    if amount > invoice.total_amount - paid:
        raise FinanceError("مبلغ پرداخت از مانده صورتحساب بیشتر است.")
    from django.utils import timezone
    invoice._paid_amount = paid + amount
    if not any(row["balance"] and row["due"] <= timezone.localdate() for row in invoice.schedule):
        invoice.inboxitem_set.update(retired=True)
    return Payment.objects.create(invoice=invoice, amount=amount, paid_on=paid_on, reference=reference)


@transaction.atomic
def record_expense(*, club, amount, branch=None, team=None, coach=None, **fields):
    from .models import ClubExpense
    if amount <= 0:
        raise FinanceError("مبلغ هزینه باید بیشتر از صفر باشد.")
    if team:
        if branch and branch.pk != team.branch_id:
            raise FinanceError("تیم و شعبه با هم سازگار نیستند.")
        branch = team.branch
    if branch and branch.club_id != club.id:
        raise FinanceError("شعبه باید متعلق به همین باشگاه باشد.")
    if coach and coach.club_id != club.id:
        raise FinanceError("مربی باید متعلق به همین باشگاه باشد.")
    return ClubExpense.objects.create(club=club, branch=branch, team=team, coach=coach, amount=amount, **fields)
