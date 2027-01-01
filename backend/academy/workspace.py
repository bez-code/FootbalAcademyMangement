import json

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from .access import authorize, scope
from .drills import staff
from .models import ProgressReport, TrainingSession, WorkDraft
from .views import InvoiceViewSet


@api_view(["GET", "PUT", "DELETE"])
def draft(request, kind, target):
    staff(request)
    if kind not in ("review", "report") or target >= 2**63:
        raise ValidationError()
    qs = TrainingSession.objects.all() if kind == "review" else ProgressReport.objects.filter(status="draft")
    get_object_or_404(scope(request, qs), pk=target)
    key = dict(user=request.user, club_id=request.club_id, kind=kind, target=target)
    saved = WorkDraft.objects.filter(**key)
    if request.method == "DELETE":
        saved.delete()
        return Response(status=204)
    if request.method == "PUT":
        if not isinstance(request.data, dict) or len(json.dumps(request.data)) > 500000:
            raise ValidationError()
        WorkDraft.objects.update_or_create(**key, defaults={"payload": request.data})
        return Response(status=204)
    return Response({"payload": saved.values_list("payload", flat=True).first()})


@api_view(["GET"])
def collections(request):
    authorize(request, "invoices")
    if not request.club_id:
        raise PermissionDenied()
    today = timezone.localdate()
    qs = InvoiceViewSet.queryset.filter(player__club_id=request.club_id).filter(
        Q(due_on__lte=today) | Q(due_on=None, period_start__lte=today))
    bucket = request.GET.get("bucket", "")
    player = request.GET.get("player", "0")
    page = request.GET.get("page", "1")
    if bucket not in ("", "today", "late") or not all(
            v.isascii() and v.isdigit() and len(v) <= 18 for v in (player, page)) or not int(page):
        raise ValidationError()
    if int(player):
        qs = qs.filter(player_id=int(player))
    totals = dict(today=0, late=0)
    debtors, matches = set(), []
    for invoice in qs.iterator(chunk_size=500):
        if invoice.balance <= 0:
            continue
        amount = 0
        first = None
        for item in invoice.schedule:
            if item["due"] > today:
                break
            if not item["balance"]:
                continue
            group = "today" if item["due"] == today else "late"
            totals[group] += item["balance"]
            if group == "late":
                debtors.add(invoice.player_id)
            if bucket == group:
                first = first or item["due"]
                amount += item["balance"]
        if amount:
            matches.append((first, invoice.pk, amount))
    matches.sort()
    offset = (int(page)-1)*40
    selected = matches[offset:offset+40]
    rows = qs.in_bulk([pk for _, pk, _ in selected]) if selected else {}
    results = [dict(InvoiceViewSet.serializer_class(rows[pk]).data, due_amount=amount, due_date=date)
               for date, pk, amount in selected]
    return Response(dict(**totals, debtors=len(debtors), count=len(matches), results=results))
