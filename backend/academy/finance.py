"""Financial operations shared by the API and future interfaces."""
from django.db import transaction
from django.db.models import Sum
from .models import Invoice, Payment


class FinanceError(ValueError):
    pass


@transaction.atomic
def create_invoice(*, player, plan, period_start, period_end, quantity=1, discount=0, description=""):
    if player.club_id != plan.club_id:
        raise FinanceError("بازیکن و الگوی شهریه باید متعلق به یک باشگاه باشند.")
    if period_end < period_start:
        raise FinanceError("پایان دوره پیش از شروع آن است.")
    if quantity < 1:
        raise FinanceError("تعداد باید حداقل یک باشد.")
    if discount < 0 or discount > plan.unit_amount * quantity:
        raise FinanceError("تخفیف باید بین صفر و مبلغ کل باشد.")
    return Invoice.objects.create(
        player=player, plan=plan, period_start=period_start, period_end=period_end,
        quantity=quantity, unit_amount=plan.unit_amount, discount=discount, description=description)


@transaction.atomic
def record_payment(*, invoice_id, amount, paid_on, reference=""):
    # PostgreSQL serializes concurrent payments against the same invoice.
    invoice = Invoice.objects.select_for_update().get(pk=invoice_id)
    paid = invoice.payments.aggregate(total=Sum("amount"))["total"] or 0
    if amount <= 0:
        raise FinanceError("مبلغ پرداخت باید بیشتر از صفر باشد.")
    if amount > invoice.total_amount - paid:
        raise FinanceError("مبلغ پرداخت از مانده مطالبه بیشتر است.")
    if amount == invoice.total_amount - paid:
        invoice.inboxitem_set.update(retired=True)
    return Payment.objects.create(invoice=invoice, amount=amount, paid_on=paid_on, reference=reference)


@transaction.atomic
def record_expense(*, club, amount, branch=None, coach=None, **fields):
    from .models import ClubExpense
    if amount <= 0:
        raise FinanceError("مبلغ هزینه باید بیشتر از صفر باشد.")
    if branch and branch.club_id != club.id:
        raise FinanceError("شعبه باید متعلق به همین باشگاه باشد.")
    if coach and coach.club_id != club.id:
        raise FinanceError("مربی باید متعلق به همین باشگاه باشد.")
    return ClubExpense.objects.create(club=club, branch=branch, coach=coach, amount=amount, **fields)
