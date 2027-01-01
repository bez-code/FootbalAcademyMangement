from io import BytesIO

import xlsxwriter
from django.db.models import BigIntegerField, F, Q, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .access import authorize, scope
from .billing import define_rule, issue, reverse
from .finance import FinanceError
from .models import BillingRule, Club, ClubExpense, FeePlan, Invoice, Payment, Player, Team


class RuleInput(serializers.Serializer):
    cycle_days = serializers.IntegerField(min_value=0, max_value=1096, default=0)
    plan = serializers.IntegerField(min_value=1)
    team = serializers.IntegerField(min_value=1)
    player = serializers.IntegerField(min_value=1, allow_null=True, default=None)
    start = serializers.DateField()
    end = serializers.DateField()
    discount = serializers.IntegerField(min_value=0, default=0)
    percent = serializers.IntegerField(min_value=0, max_value=100, default=0)
    installments = serializers.IntegerField(min_value=1, max_value=36, default=1)
    interval = serializers.IntegerField(min_value=1, max_value=365, default=30)


class ReversalInput(serializers.Serializer):
    reason = serializers.CharField(max_length=250)
    amount = serializers.IntegerField(min_value=1, required=False)
    paid_on = serializers.DateField(required=False)
    reference = serializers.CharField(max_length=100, allow_blank=True, required=False)


def selected_club(request):
    authorize(request, "invoices")
    pk = serializers.IntegerField(min_value=1).run_validation(request.query_params.get("club", request.club_id))
    return get_object_or_404(scope(request, Club.objects.all()), pk=pk)


@api_view(["GET", "POST"])
def rules(request):
    club = selected_club(request)
    if request.method == "GET":
        rows = BillingRule.objects.filter(plan__club=club).order_by("-pk").values(
            "id", "plan_id", "team_id", "player_id", "start", "end", "active", "percent",
            "discount", "installments", "interval", "cycle_days")
        return Response(list(rows))
    form = RuleInput(data=request.data)
    form.is_valid(raise_exception=True)
    data = form.validated_data
    data["plan"] = get_object_or_404(FeePlan, club=club, pk=data["plan"])
    data["team"] = get_object_or_404(Team, branch__club=club, pk=data["team"])
    if data["player"]:
        data["player"] = get_object_or_404(Player, club=club, pk=data["player"])
    try:
        rule = define_rule(**data)
    except FinanceError as exc:
        raise serializers.ValidationError(str(exc)) from exc
    return Response({"id": rule.pk}, status=201)


@api_view(["POST"])
def run_rule(request, pk, operation):
    club = selected_club(request)
    rule = get_object_or_404(BillingRule, pk=pk, plan__club=club)
    if operation == "stop":
        rule.active = False
        rule.save(update_fields=["active"])
        return Response(status=204)
    try:
        return Response({"created": issue(pk)})
    except FinanceError as exc:
        raise serializers.ValidationError(str(exc)) from exc


@api_view(["POST"])
def adjust(request, pk):
    authorize(request, "payments")
    payment = get_object_or_404(scope(request, Payment.objects.all()), pk=pk)
    form = ReversalInput(data=request.data)
    form.is_valid(raise_exception=True)
    try:
        return Response({"replacement": reverse(payment, request.user, **form.validated_data)})
    except FinanceError as exc:
        raise serializers.ValidationError(str(exc)) from exc


def workbook(tables):
    out = BytesIO()
    with xlsxwriter.Workbook(out, {"in_memory": True, "strings_to_formulas": False,
                                   "strings_to_urls": False}) as book:
        header = book.add_format({"bold": True, "bg_color": "#086955", "font_color": "#ffffff"})
        money = book.add_format({"num_format": "#,##0"})
        for name, headings, rows in tables:
            sheet = book.add_worksheet(name)
            sheet.right_to_left()
            sheet.freeze_panes(1, 0)
            sheet.set_column(0, len(headings)-1, 24)
            sheet.write_row(0, 0, headings, header)
            last = 0
            for last, row in enumerate(rows, 1):
                for col, value in enumerate(row):
                    if isinstance(value, int):
                        sheet.write_number(last, col, value, money)
                    else:
                        sheet.write_string(last, col, str(value or ""))
            sheet.autofilter(0, 0, last, len(headings)-1)
    response = HttpResponse(out.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    response["Content-Disposition"] = 'attachment; filename="football-yar.xlsx"'
    response["Cache-Control"] = "private, no-store"
    return response


@api_view(["GET"])
def report(request):
    club = selected_club(request)
    invoices = Invoice.objects.filter(player__club=club)
    expenses = ClubExpense.objects.filter(club=club)
    payments = Payment.objects.filter(invoice__player__club=club)
    groups = {}

    def group(branch_id, branch, team_id, team):
        key = (branch_id or 0, team_id or 0)
        return groups.setdefault(key, dict(branch=f"{branch} · {branch_id}" if branch_id else "بدون شعبه",
            team=f"{team} · {team_id}" if team_id else "بدون تیم", billed=0, paid=0, balance=0, spent=0))

    # Aggregate separately so multiple payments do not multiply invoice totals.
    dimensions = ("team__branch_id", "team__branch__name", "team_id", "team__name")
    net = F("quantity") * F("unit_amount") - F("discount")
    for *key, total in invoices.values_list(*dimensions).annotate(total=Sum(net, output_field=BigIntegerField())):
        group(*key)["billed"] = total
    payment_dims = ["invoice__" + field for field in dimensions]
    for *key, total in payments.filter(reversed_at=None).values_list(*payment_dims).annotate(total=Sum("amount")):
        group(*key)["paid"] = total
    expense_dims = ("branch_id", "branch__name", "team_id", "team__name")
    for *key, total in expenses.values_list(*expense_dims).annotate(total=Sum("amount")):
        group(*key)["spent"] = total
    rows = [groups[k] for k in sorted(groups)]
    for row in rows:
        row["balance"] = row["billed"] - row["paid"]
    if request.query_params.get("export") != "xlsx":
        return Response(rows, headers={"Cache-Control": "private, no-store"})
    invoices = invoices.select_related("team", "plan", "player").annotate(
        _paid_amount=Sum("payments__amount", filter=Q(payments__reversed_at=None), default=0))
    expenses = expenses.select_related("branch", "team")
    payments = payments.select_related("invoice__player")
    return workbook([
        ("گزارش تومان", ["شعبه", "تیم", "شهریه", "دریافت خالص", "مانده", "هزینه"],
         (r.values() for r in rows)),
        ("صورتحساب‌ها", ["کد", "بازیکن", "الگو", "تیم", "شروع", "پایان", "تخفیف", "نهایی", "پرداختی", "مانده"],
         ((i.pk, i.player.full_name, i.plan.name, i.team, i.period_start, i.period_end, i.discount,
           i.total_amount, i.paid_amount, i.balance) for i in invoices)),
        ("اقساط", ["صورتحساب", "بازیکن", "سررسید", "مبلغ", "پرداختی", "مانده"],
         ((i.pk, i.player.full_name, row["due"], row["amount"], row["paid"], row["balance"])
          for i in invoices for row in i.schedule)),
        ("رسیدها", ["رسید", "صورتحساب", "بازیکن", "تاریخ", "مبلغ", "مرجع", "برگشت", "علت", "جایگزین رسید"],
         ((p.pk, p.invoice_id, p.invoice.player.full_name, p.paid_on, p.amount, p.reference,
           p.reversed_at, p.reason, p.replaces_id) for p in payments)),
        ("هزینه‌ها", ["عنوان", "شعبه", "تیم", "تاریخ", "مبلغ", "مرجع"],
         ((e.title, e.branch, e.team, e.paid_on, e.amount, e.reference) for e in expenses)),
    ])
