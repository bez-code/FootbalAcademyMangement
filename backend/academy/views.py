from rest_framework import mixins, viewsets
from .access import authorize, scope
from rest_framework.decorators import api_view, action
from rest_framework.response import Response
from .models import Club, Branch, Season, Team, Player, Membership
from .serializers import (ClubSerializer, BranchSerializer, SeasonSerializer,
                          TeamSerializer, PlayerSerializer, MembershipSerializer)


class ListCreateViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        authorize(request, request.path.split("/")[2])

    def get_queryset(self):
        qs = scope(self.request, super().get_queryset())
        a = self.request.access
        if qs.model == Player and a and a.role == "family":
            return qs.filter(pk__in=a.children.all())
        return qs

    def get_serializer(self, *args, **kwargs):
        obj = super().get_serializer(*args, **kwargs)
        serializer = getattr(obj, "child", obj)
        for field in serializer.fields.values():
            relation = getattr(field, "child_relation", field)
            if getattr(relation, "queryset", None) is not None:
                relation.queryset = scope(self.request, relation.queryset)
        a = self.request.access
        if isinstance(serializer, PlayerSerializer) and self.action == "list":
            for name in ("guardian_name", "guardian_phone", "guardian_email"):
                serializer.fields.pop(name, None)
        if isinstance(serializer, PlayerSerializer) and a and a.role != "manager" and "members" not in a.features:
            for name in ("guardian_email", "guardian_phone", "guardian_name", "birth_date", "insurance_until"):
                serializer.fields.pop(name, None)
        return obj


class ClubViewSet(ListCreateViewSet):
    queryset = Club.objects.order_by("id")
    serializer_class = ClubSerializer


class BranchViewSet(ListCreateViewSet):
    queryset = Branch.objects.order_by("id")
    serializer_class = BranchSerializer


class SeasonViewSet(ListCreateViewSet):
    queryset = Season.objects.order_by("id")
    serializer_class = SeasonSerializer


class TeamViewSet(ListCreateViewSet):
    queryset = Team.objects.select_related("branch", "season").order_by("id")
    serializer_class = TeamSerializer


class PlayerViewSet(ListCreateViewSet):
    queryset = Player.objects.order_by("id")
    serializer_class = PlayerSerializer

    @action(detail=True, methods=["get", "post"])
    def dossier(self, request, pk=None):
        from .dossier import dossier
        return dossier(request, self.get_object())

    @action(detail=True, methods=["post"])
    def contact(self, request, pk=None):
        player = self.get_object()
        data = {key: request.data.get(key) for key in ("guardian_email", "guardian_phone")}
        form = self.get_serializer(player, data=data, partial=True)
        form.is_valid(raise_exception=True)
        for key, value in form.validated_data.items():
            setattr(player, key, value)
        player.save(update_fields=list(data))
        return Response(form.validated_data)


class MembershipViewSet(ListCreateViewSet):
    queryset = Membership.objects.select_related("player", "team").order_by("id")
    serializer_class = MembershipSerializer


@api_view(["GET"])
def summary(request):
    authorize(request, "memberships")
    return Response({
        "clubs": scope(request, Club.objects.all()).count(),
        "branches": scope(request, Branch.objects.all()).count(),
        "teams": scope(request, Team.objects.all()).count(),
        "players": scope(request, Player.objects.all()).count(),
        "memberships": scope(request, Membership.objects.all()).count(),
    })


from django.db.models import Sum, Q
from .models import FeePlan, Invoice, Payment
from .serializers import FeePlanSerializer, InvoiceSerializer, PaymentSerializer


class FeePlanViewSet(ListCreateViewSet):
    queryset = FeePlan.objects.order_by("id")
    serializer_class = FeePlanSerializer


class FinancialList(ListCreateViewSet):
    def list(self, request, *args, **kwargs):
        from rest_framework.pagination import PageNumberPagination
        from rest_framework import serializers
        qs = self.get_queryset()
        if "player" in request.query_params:
            player = serializers.IntegerField(min_value=1, max_value=2**63-1).run_validation(
                request.query_params["player"])
            field = "player_id" if qs.model == Invoice else "invoice__player_id"
            qs = qs.filter(**{field:player})
        if "page" not in request.query_params:
            return Response(self.get_serializer(qs, many=True).data)
        pager = PageNumberPagination()
        pager.page_size = 40
        page = pager.paginate_queryset(qs.order_by("-id"), request, view=self)
        return pager.get_paginated_response(self.get_serializer(page, many=True).data)


class InvoiceViewSet(FinancialList):
    queryset = Invoice.objects.select_related("player", "plan").annotate(
        _paid_amount=Sum("payments__amount", filter=Q(payments__reversed_at=None), default=0)).order_by("id")
    serializer_class = InvoiceSerializer


class PaymentViewSet(FinancialList):
    queryset = Payment.objects.select_related("invoice__player", "invoice__plan").order_by("id")
    serializer_class = PaymentSerializer


@api_view(["GET"])
def finance_summary(request):
    authorize(request, "invoices")
    from django.db.models import F, BigIntegerField, ExpressionWrapper
    club_id = request.query_params.get("club")
    invoices = scope(request, Invoice.objects.all())
    payments = scope(request, Payment.objects.all())
    expenses = scope(request, ClubExpense.objects.all())
    if club_id:
        if not club_id.isdecimal() or not scope(request, Club.objects.all()).filter(pk=club_id).exists():
            return Response({"detail": "باشگاه معتبر نیست."}, status=400)
        invoices = invoices.filter(player__club_id=club_id)
        payments = payments.filter(invoice__player__club_id=club_id)
        expenses = expenses.filter(club_id=club_id)
    net = ExpressionWrapper(F("unit_amount") * F("quantity") - F("discount"), output_field=BigIntegerField())
    total = invoices.aggregate(total=Sum(net, default=0))["total"]
    paid = payments.filter(reversed_at=None).aggregate(total=Sum("amount", default=0))["total"]
    spent = expenses.aggregate(total=Sum("amount", default=0))["total"]
    return Response({"invoiced": total, "paid": paid, "outstanding": total - paid,
                     "expenses": spent, "tuition_net": paid - spent, "unit": "toman"})


from .models import Coach, TrainingSession
from .serializers import CoachSerializer, TrainingSessionSerializer, AttendanceBatchSerializer
from .training import attendance_roster


class CoachViewSet(ListCreateViewSet):
    queryset = Coach.objects.order_by("id")
    serializer_class = CoachSerializer


class TrainingSessionViewSet(ListCreateViewSet):
    queryset = TrainingSession.objects.select_related("team", "coach").order_by("-starts_at", "-id")
    serializer_class = TrainingSessionSerializer

    def get_serializer(self, *args, **kwargs):
        result = super().get_serializer(*args, **kwargs)
        access = self.request.access
        if access and access.role == "staff" and "training" not in access.features:
            # Feed editors only need the list of sessions to link a post.
            fields = getattr(result, "child", result).fields
            for key in set(fields) - {"id", "team", "title", "starts_at"}:
                fields.pop(key)
        return result

    @action(detail=True, methods=["post"])
    def reschedule(self, request, pk=None):
        from rest_framework import serializers
        from .inbox import reschedule
        session = self.get_object()
        start = serializers.DateTimeField().run_validation(request.data.get("starts_at"))
        try:
            updated = reschedule(session.pk, start)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        return Response(self.get_serializer(updated).data)

    @action(detail=True, methods=["get", "post"], url_path="attendance")
    def attendance(self, request, pk=None):
        authorize(request, "evaluations")
        session = self.get_object()
        if request.method == "POST":
            serializer = AttendanceBatchSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            session = serializer.save(session_id=session.id)
        return Response({"session": session.id, "coach_status": session.coach_status,
                         "players": attendance_roster(session)})


from .models import PlayerEvaluation, ProgressReport
from .serializers import PlayerEvaluationSerializer, ProgressReportSerializer, ReportNarrativeSerializer
from .progress import ProgressError, publish_report, update_draft, refresh_draft_metrics


class PlayerEvaluationViewSet(ListCreateViewSet):
    queryset = PlayerEvaluation.objects.select_related("player", "session").order_by("-created_at", "-id")
    serializer_class = PlayerEvaluationSerializer


class ProgressReportViewSet(ListCreateViewSet):
    queryset = ProgressReport.objects.select_related("player", "team").order_by("-created_at", "-id")
    serializer_class = ProgressReportSerializer

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        report = self.get_object()
        try:
            return Response(self.get_serializer(publish_report(report.id)).data)
        except ProgressError as exc:
            return Response({"detail": str(exc)}, status=400)

    @action(detail=True, methods=["post"])
    def refresh_metrics(self, request, pk=None):
        report = self.get_object()
        try:
            return Response(self.get_serializer(refresh_draft_metrics(report.id)).data)
        except ProgressError as exc:
            return Response({"detail": str(exc)}, status=400)

    @action(detail=True, methods=["post"])
    def narrative(self, request, pk=None):
        report = self.get_object()
        serializer = ReportNarrativeSerializer(data=request.data, context={"club": report.player.club_id})
        serializer.is_valid(raise_exception=True)
        try:
            return Response(self.get_serializer(update_draft(report.id, **serializer.validated_data)).data)
        except ProgressError as exc:
            return Response({"detail": str(exc)}, status=400)


@api_view(["GET"])
def family_reports(request):
    authorize(request, "family")
    player = request.query_params.get("player", "")
    if not player.isdecimal():
        return Response({"detail": "بازیکن را انتخاب کنید."}, status=400)
    reports = scope(request, ProgressReport.objects.select_related("player", "team")).filter(player_id=player, status=ProgressReport.Status.PUBLISHED)
    if request.access and request.access.role == "family":
        reports = reports.filter(player__in=request.access.children.all())
    return Response(ProgressReportSerializer(reports.order_by("-period_end"), many=True).data)


from .models import FeedPost, Team
from .serializers import FeedPostSerializer
from .feed import publish_post, readership


class FeedPostViewSet(ListCreateViewSet):
    queryset = FeedPost.objects.select_related("coach").prefetch_related("teams").order_by("-created_at", "-id")
    serializer_class = FeedPostSerializer

    @action(detail=True, methods=["get"])
    def reads(self, request, pk=None):
        authorize(request, "players")
        post = self.get_object()
        if post.status != FeedPost.Status.PUBLISHED:
            return Response(status=404)
        return Response(readership(post), headers={"Cache-Control": "private, no-store"})

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        post = self.get_object()
        return Response(self.get_serializer(publish_post(post.id)).data)


@api_view(["GET"])
def team_feed(request):
    authorize(request, "feed-posts")
    team = request.query_params.get("team", "")
    if not team.isdecimal() or not scope(request, Team.objects.all()).filter(pk=team).exists():
        return Response({"detail": "تیم معتبر انتخاب کنید."}, status=400)
    posts = scope(request, FeedPost.objects.select_related("coach").prefetch_related("teams")).filter(teams__id=team, status=FeedPost.Status.PUBLISHED).order_by("-published_at", "-id")
    return Response(FeedPostSerializer(posts, many=True).data)


from .models import ClubExpense
from .serializers import ClubExpenseSerializer


class ClubExpenseViewSet(ListCreateViewSet):
    queryset = ClubExpense.objects.select_related("club", "branch", "coach").order_by("-paid_on", "-id")
    serializer_class = ClubExpenseSerializer


from .models import NotificationBatch
from .serializers import NotificationBatchSerializer
from .notifications import simulate_batch, audience_ids, NotificationError


class NotificationBatchViewSet(ListCreateViewSet):
    queryset = NotificationBatch.objects.prefetch_related("teams", "messages__player").order_by("-id")
    serializer_class = NotificationBatchSerializer

    @action(detail=False, methods=["post"])
    def preview(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            ids = audience_ids(data["club"], data["teams"])
        except NotificationError as exc:
            return Response({"detail": str(exc)}, status=400)
        return Response(Player.objects.filter(pk__in=ids).order_by("full_name", "id").values("id", "full_name"))

    @action(detail=True, methods=["post"])
    def simulate(self, request, pk=None):
        batch = self.get_object()
        simulate_batch(batch.id)
        return Response(self.get_serializer(self.get_object()).data)
