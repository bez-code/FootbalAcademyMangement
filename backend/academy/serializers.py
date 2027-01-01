from rest_framework import serializers
from .models import Club, Branch, Season, Team, Player, Membership


class ClubSerializer(serializers.ModelSerializer):
    class Meta:
        model = Club
        fields = ["id", "name"]


class BranchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = ["id", "club", "name"]


class SeasonSerializer(serializers.ModelSerializer):
    class Meta:
        model = Season
        fields = ["id", "club", "name", "start_date", "end_date"]

    def validate(self, attrs):
        if attrs["end_date"] < attrs["start_date"]:
            raise serializers.ValidationError("پایان فصل باید پس از شروع آن باشد.")
        return attrs


class TeamSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    season_name = serializers.CharField(source="season.name", read_only=True)

    class Meta:
        model = Team
        fields = ["id", "branch", "season", "name", "age_group", "branch_name", "season_name"]

    def validate(self, attrs):
        if attrs["branch"].club_id != attrs["season"].club_id:
            raise serializers.ValidationError("شعبه و فصل باید متعلق به یک باشگاه باشند.")
        return attrs


class PlayerSerializer(serializers.ModelSerializer):
    insurance_until = serializers.DateField(required=True)
    class Meta:
        model = Player
        fields = ["id", "club", "full_name", "birth_date", "insurance_until", "guardian_name", "guardian_phone", "guardian_email"]


class MembershipSerializer(serializers.ModelSerializer):
    player_name = serializers.CharField(source="player.full_name", read_only=True)
    team_name = serializers.CharField(source="team.name", read_only=True)

    class Meta:
        model = Membership
        fields = ["id", "player", "team", "start_date", "end_date", "kind", "player_name", "team_name"]
        validators = []

    def validate(self, attrs):
        if attrs["player"].club_id != attrs["team"].branch.club_id:
            raise serializers.ValidationError("بازیکن و تیم باید متعلق به یک باشگاه باشند.")
        if attrs.get("end_date") and attrs["end_date"] < attrs["start_date"]:
            raise serializers.ValidationError("پایان عضویت پیش از شروع آن است.")
        if Membership.objects.filter(player=attrs["player"], team=attrs["team"]).exists():
            raise serializers.ValidationError("این عضویت قبلاً ثبت شده است.")
        return attrs


from .models import FeePlan, Invoice, Payment
from .finance import FinanceError, create_invoice, record_payment


class FeePlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeePlan
        fields = ["id", "club", "name", "kind", "unit_amount", "sessions_per_package"]

    def validate(self, attrs):
        if attrs["unit_amount"] <= 0:
            raise serializers.ValidationError("مبلغ الگو باید بیشتر از صفر باشد.")
        if attrs["kind"] == FeePlan.Kind.SESSIONS and (attrs.get("sessions_per_package") or 0) < 1:
            raise serializers.ValidationError("تعداد جلسات بسته را وارد کنید.")
        if attrs["kind"] != FeePlan.Kind.SESSIONS:
            attrs["sessions_per_package"] = None
        return attrs


class InvoiceSerializer(serializers.ModelSerializer):
    player_name = serializers.CharField(source="player.full_name", read_only=True)
    plan_name = serializers.CharField(source="plan.name", read_only=True)
    total_amount = serializers.IntegerField(read_only=True)
    paid_amount = serializers.IntegerField(read_only=True)
    balance = serializers.IntegerField(read_only=True)

    class Meta:
        model = Invoice
        fields = ["id", "player", "plan", "team", "installments", "interval", "due_on", "schedule", "period_start", "period_end", "quantity", "unit_amount",
                  "discount", "description", "player_name", "plan_name", "total_amount", "paid_amount", "balance"]
        read_only_fields = ["unit_amount"]

    def create(self, validated_data):
        try:
            return create_invoice(**validated_data)
        except FinanceError as exc:
            raise serializers.ValidationError(str(exc)) from exc


class PaymentSerializer(serializers.ModelSerializer):
    invoice_label = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = ["id", "invoice", "amount", "paid_on", "reference", "invoice_label",
                  "reversed_at", "reason", "replaces", "reversed_by"]
        read_only_fields = ["reversed_at", "reason", "replaces", "reversed_by"]

    def get_invoice_label(self, obj):
        return f"{obj.invoice.player.full_name} · {obj.invoice.plan.name} · #{obj.invoice_id}"

    def create(self, validated_data):
        invoice = validated_data.pop("invoice")
        try:
            return record_payment(invoice_id=invoice.pk, **validated_data)
        except FinanceError as exc:
            raise serializers.ValidationError(str(exc)) from exc


from .models import Coach, TrainingSession, AttendanceStatus
from .training import TrainingError, record_attendance


class CoachSerializer(serializers.ModelSerializer):
    class Meta:
        model = Coach
        fields = ["id", "club", "name"]


class TrainingSessionSerializer(serializers.ModelSerializer):
    team_name = serializers.CharField(source="team.name", read_only=True)
    coach_name = serializers.CharField(source="coach.name", read_only=True)

    weekdays = serializers.ListField(child=serializers.IntegerField(min_value=0, max_value=6), write_only=True, required=False)
    repeat_until = serializers.DateField(write_only=True, required=False)
    created_count = serializers.IntegerField(read_only=True)

    def create(self, data):
        from datetime import timedelta
        from django.utils import timezone
        from django.db import transaction
        from .scheduling import reserve
        days = data.pop("weekdays", [])
        until = data.pop("repeat_until", None)
        start = timezone.localtime(data.pop("starts_at"))
        starts = [start]
        data["venue"] = " ".join(data.get("venue", "").split())
        if until or days:
            if not until or not days or not data["venue"]:
                raise serializers.ValidationError("برای تکرار، زمین، روزهای هفته و تاریخ پایان را مشخص کنید.")
            span = (until - start.date()).days
            if not 0 <= span <= 366:
                raise serializers.ValidationError("پایان دوره را از روز شروع تا یک سال بعد انتخاب کنید.")
            starts = [start + timedelta(days=i) for i in range(span+1) if (start.weekday()+2+i)%7 in days]
            if not starts:
                raise serializers.ValidationError("در بازه انتخابی روز تمرین وجود ندارد. پایان دوره را تغییر دهید.")
        with transaction.atomic():
            try:
                reserve(data["team"], data["coach"], data["venue"], starts, data.get("duration_minutes", 60))
            except ValueError as exc:
                raise serializers.ValidationError(str(exc))
            first = TrainingSession.objects.create(starts_at=starts[0], **data)
            TrainingSession.objects.bulk_create([TrainingSession(starts_at=s, **data) for s in starts[1:]])
            first.created_count = len(starts)
            return first

    class Meta:
        model = TrainingSession
        fields = ["id", "team", "coach", "title", "starts_at", "duration_minutes", "training_plan",
                  "weekdays", "repeat_until", "created_count", "venue", "coach_status", "team_name", "coach_name"]
        read_only_fields = ["coach_status"]

    def validate(self, attrs):
        if attrs["team"].branch.club_id != attrs["coach"].club_id:
            raise serializers.ValidationError("تیم و مربی باید متعلق به یک باشگاه باشند.")
        if attrs.get("duration_minutes", 60) < 1:
            raise serializers.ValidationError("مدت جلسه باید بیشتر از صفر باشد.")
        return attrs


class AttendanceEntrySerializer(serializers.Serializer):
    player = serializers.IntegerField(min_value=1)
    status = serializers.ChoiceField(choices=AttendanceStatus.choices)


class AttendanceBatchSerializer(serializers.Serializer):
    entries = AttendanceEntrySerializer(many=True)
    coach_status = serializers.ChoiceField(choices=["", *AttendanceStatus.values], required=False, allow_blank=True)

    def save(self, **kwargs):
        try:
            return record_attendance(session_id=kwargs["session_id"], **self.validated_data)
        except TrainingError as exc:
            raise serializers.ValidationError(str(exc)) from exc


from .models import PlayerEvaluation, ProgressReport
from .progress import ProgressError, create_evaluation, create_report


class PlayerEvaluationSerializer(serializers.ModelSerializer):
    player_name = serializers.CharField(source="player.full_name", read_only=True)
    session_title = serializers.CharField(source="session.title", read_only=True)

    class Meta:
        model = PlayerEvaluation
        fields = ["id", "session", "player", "technical", "tactical", "physical", "teamwork",
                  "feedback", "player_name", "session_title"]
        validators = []
        extra_kwargs = {key: {"min_value": 1, "max_value": 5}
                        for key in ("technical", "tactical", "physical", "teamwork")}

    def create(self, validated_data):
        try:
            return create_evaluation(author=self.context["request"].user, **validated_data)
        except ProgressError as exc:
            raise serializers.ValidationError(str(exc)) from exc


class ProgressReportSerializer(serializers.ModelSerializer):
    team_name = serializers.CharField(source="team.name", default="کل باشگاه", read_only=True)

    def validate(self, attrs):
        from .access import is_coach
        if is_coach(getattr(self.context.get("request"), "access", None)) and not attrs.get("team"):
            raise serializers.ValidationError("تیم بازیکن را انتخاب کنید.")
        return attrs

    player_name = serializers.CharField(source="player.full_name", read_only=True)

    class Meta:
        model = ProgressReport
        fields = ["id", "team", "team_name", "player", "player_name", "period_start", "period_end", "strengths",
                  "next_steps", "development", "metrics", "status", "published_at"]
        read_only_fields = ["development", "metrics", "status", "published_at"]

    def create(self, validated_data):
        try:
            return create_report(author=self.context["request"].user, **validated_data)
        except ProgressError as exc:
            raise serializers.ValidationError(str(exc)) from exc


class DevelopmentSerializer(serializers.Serializer):
    def get_fields(self):
        from .models import SkillTest
        fields = super().get_fields()
        for test in SkillTest.objects.filter(club_id=self.context.get("club")):
            fields[f"custom_{test.pk}"] = serializers.DecimalField(
                max_digits=10, decimal_places=2, min_value=test.minimum, max_value=test.maximum, required=False)
        return fields

    def to_internal_value(self, data):
        if isinstance(data, dict) and set(data) - set(self.fields):
            raise serializers.ValidationError("آزمون نامعتبر است.")
        attrs = super().to_internal_value(data)
        return {k:float(v) if k.startswith("custom_") else v for k,v in attrs.items()}

    goal = serializers.CharField(required=False, max_length=250)
    criterion = serializers.CharField(required=False, max_length=250)
    reflection = serializers.CharField(required=False, max_length=500)
    review = serializers.DateField(required=False)
    sprint20 = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=1, required=False)
    juggling = serializers.IntegerField(min_value=0, max_value=99999, required=False)
    controls = serializers.IntegerField(min_value=0, max_value=10, required=False)

    def validate(self, attrs):
        if "review" in attrs:
            attrs["review"] = attrs["review"].isoformat()
        if "sprint20" in attrs:
            attrs["sprint20"] = float(attrs["sprint20"])
        return attrs


class ReportNarrativeSerializer(serializers.Serializer):
    development = DevelopmentSerializer(required=False)
    strengths = serializers.CharField(allow_blank=True)
    next_steps = serializers.CharField(allow_blank=True)


from .models import FeedPost
from .feed import FeedError, create_post


class FeedPostSerializer(serializers.ModelSerializer):
    coach_name = serializers.CharField(source="coach.name", read_only=True)
    team_names = serializers.SlugRelatedField(source="teams", slug_field="name", many=True, read_only=True)

    class Meta:
        model = FeedPost
        fields = ["id", "club", "coach", "coach_name", "teams", "team_names", "session", "kind",
                  "title", "body", "media_url", "status", "published_at", "created_at"]
        read_only_fields = ["status", "published_at", "created_at"]

    def create(self, validated_data):
        try:
            return create_post(**validated_data)
        except FeedError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_media_url(self, value):
        if value and not value.lower().startswith(("https://", "http://")):
            raise serializers.ValidationError("پیوند باید با http یا https شروع شود.")
        return value


from .models import ClubExpense
from .finance import record_expense


class ClubExpenseSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True, default="")
    coach_name = serializers.CharField(source="coach.name", read_only=True, default="")

    class Meta:
        model = ClubExpense
        fields = ["id", "club", "branch", "team", "coach", "branch_name", "coach_name", "title",
                  "category", "amount", "paid_on", "reference", "created_at"]
        read_only_fields = ["created_at"]

    def create(self, validated_data):
        try:
            return record_expense(**validated_data)
        except FinanceError as exc:
            raise serializers.ValidationError(str(exc)) from exc


from .models import NotificationBatch, NotificationMessage
from .notifications import NotificationError, queue_batch


class NotificationMessageSerializer(serializers.ModelSerializer):
    player_name = serializers.CharField(source="player.full_name", read_only=True)

    class Meta:
        model = NotificationMessage
        fields = ["id", "player", "player_name", "status", "processed_at"]


class NotificationBatchSerializer(serializers.ModelSerializer):
    channel = serializers.ChoiceField(choices=["sms", "email"], error_messages={"invalid_choice": "پیامک یا ایمیل را انتخاب کنید."})
    request_id = serializers.UUIDField(required=False, write_only=True)
    messages = NotificationMessageSerializer(many=True, read_only=True)
    team_names = serializers.SlugRelatedField(source="teams", slug_field="name", many=True, read_only=True)

    class Meta:
        model = NotificationBatch
        fields = ["id", "club", "teams", "team_names", "channel", "request_id", "title", "body", "messages", "created_at"]
        read_only_fields = ["created_at"]

    def create(self, validated_data):
        try:
            return queue_batch(**validated_data)
        except NotificationError as exc:
            raise serializers.ValidationError(str(exc)) from exc
