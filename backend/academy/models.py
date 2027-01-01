from django.db import models


class Club(models.Model):
    trial_until = models.DateTimeField(null=True, blank=True)
    name = models.CharField(max_length=150)

    def __str__(self):
        return self.name


class Branch(models.Model):
    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="branches")
    name = models.CharField(max_length=150)

    def __str__(self):
        return self.name


class Season(models.Model):
    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="seasons")
    name = models.CharField(max_length=80)
    start_date = models.DateField()
    end_date = models.DateField()

    def __str__(self):
        return self.name


class Team(models.Model):
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name="teams")
    season = models.ForeignKey(Season, on_delete=models.PROTECT, related_name="teams")
    name = models.CharField(max_length=150)
    age_group = models.PositiveSmallIntegerField()

    def __str__(self):
        return self.name


class Player(models.Model):
    private_record = models.TextField(blank=True)
    insurance_until = models.DateField(null=True)
    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="players")
    full_name = models.CharField(max_length=150)
    birth_date = models.DateField()
    guardian_name = models.CharField(max_length=150, blank=True)
    guardian_email = models.EmailField(blank=True)
    guardian_phone = models.CharField(max_length=15, blank=True)

    def __str__(self):
        return self.full_name


class Membership(models.Model):
    player = models.ForeignKey(Player, on_delete=models.PROTECT, related_name="memberships")
    team = models.ForeignKey(Team, on_delete=models.PROTECT, related_name="memberships")
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    kind = models.CharField(max_length=12, choices=[("primary", "Primary"), ("guest", "Guest")], default="primary")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["player", "team"], name="unique_player_team_membership")
        ]


class FeePlan(models.Model):
    class Kind(models.TextChoices):
        MONTHLY = "monthly", "Monthly"
        SESSIONS = "sessions", "Session package"
        ATTENDANCE = "attendance", "Per attendance"
        COURSE = "course", "Fixed course"
        CUSTOM = "custom", "Custom"

    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="fee_plans")
    name = models.CharField(max_length=150)
    kind = models.CharField(max_length=12, choices=Kind.choices)
    unit_amount = models.PositiveBigIntegerField(help_text="Toman")
    sessions_per_package = models.PositiveSmallIntegerField(null=True, blank=True)


class BillingRule(models.Model):
    cycle_days = models.PositiveSmallIntegerField(default=0)
    plan = models.ForeignKey(FeePlan, on_delete=models.PROTECT)
    team = models.ForeignKey(Team, on_delete=models.PROTECT)
    player = models.ForeignKey(Player, null=True, blank=True, on_delete=models.PROTECT)
    start = models.DateField()
    end = models.DateField()
    discount = models.PositiveBigIntegerField(default=0)
    percent = models.PositiveSmallIntegerField(default=0)
    installments = models.PositiveSmallIntegerField(default=1)
    interval = models.PositiveSmallIntegerField(default=30)
    active = models.BooleanField(default=True)


class Invoice(models.Model):
    team = models.ForeignKey(Team, null=True, blank=True, on_delete=models.PROTECT)
    rule = models.ForeignKey(BillingRule, null=True, on_delete=models.PROTECT)
    billing_key = models.CharField(max_length=100, null=True, unique=True)
    installments = models.PositiveSmallIntegerField(default=1)
    interval = models.PositiveSmallIntegerField(default=30)
    due_on = models.DateField(null=True, blank=True)
    player = models.ForeignKey(Player, on_delete=models.PROTECT, related_name="invoices")
    plan = models.ForeignKey(FeePlan, on_delete=models.PROTECT, related_name="invoices")
    period_start = models.DateField()
    period_end = models.DateField()
    quantity = models.PositiveIntegerField(default=1)
    unit_amount = models.PositiveBigIntegerField(help_text="Snapshot in toman")
    discount = models.PositiveBigIntegerField(default=0, help_text="Toman")
    description = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def total_amount(self):
        return self.unit_amount * self.quantity - self.discount

    @property
    def paid_amount(self):
        if hasattr(self, "_paid_amount"):
            return self._paid_amount
        from django.db.models import Sum
        return self.payments.filter(reversed_at=None).aggregate(total=Sum("amount"))["total"] or 0

    @property
    def schedule(self):
        from datetime import timedelta
        base, extra = divmod(self.total_amount, self.installments)
        paid = self.paid_amount
        rows = []
        for n in range(self.installments):
            amount = base + int(n < extra)
            applied = min(paid, amount)
            paid -= applied
            rows.append(dict(due=(self.due_on or self.period_start) + timedelta(days=n * self.interval),
                             amount=amount, paid=applied, balance=amount-applied))
        return rows

    @property
    def balance(self):
        return self.total_amount - self.paid_amount


class Payment(models.Model):
    reversed_at = models.DateTimeField(null=True)
    reversed_by = models.ForeignKey("auth.User", null=True, on_delete=models.PROTECT)
    reason = models.CharField(max_length=250, blank=True)
    replaces = models.OneToOneField("self", null=True, on_delete=models.PROTECT, related_name="replacement")
    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name="payments")
    amount = models.PositiveBigIntegerField(help_text="Toman")
    paid_on = models.DateField()
    reference = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class Coach(models.Model):
    account = models.OneToOneField("ClubAccess", null=True, on_delete=models.SET_NULL)
    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="coaches")
    name = models.CharField(max_length=150)


class AttendanceStatus(models.TextChoices):
    PRESENT = "present", "Present"
    LATE = "late", "Late"
    ABSENT = "absent", "Absent"
    EXCUSED = "excused", "Excused"


class TrainingSession(models.Model):
    venue = models.CharField(max_length=100, blank=True)
    schedule_version = models.PositiveIntegerField(default=0)
    team = models.ForeignKey(Team, on_delete=models.PROTECT, related_name="training_sessions")
    coach = models.ForeignKey(Coach, on_delete=models.PROTECT, related_name="training_sessions")
    title = models.CharField(max_length=150)
    starts_at = models.DateTimeField()
    duration_minutes = models.PositiveSmallIntegerField(default=60)
    training_plan = models.TextField(blank=True)
    coach_status = models.CharField(max_length=12, choices=AttendanceStatus.choices, blank=True)


class Attendance(models.Model):
    session = models.ForeignKey(TrainingSession, on_delete=models.PROTECT, related_name="attendance")
    player = models.ForeignKey(Player, on_delete=models.PROTECT, related_name="attendance")
    status = models.CharField(max_length=12, choices=AttendanceStatus.choices)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["session", "player"], name="unique_session_player_attendance")
        ]


class PlayerEvaluation(models.Model):
    author = models.ForeignKey("auth.User", null=True, on_delete=models.SET_NULL)
    session = models.ForeignKey(TrainingSession, on_delete=models.PROTECT, related_name="evaluations")
    player = models.ForeignKey(Player, on_delete=models.PROTECT, related_name="evaluations")
    technical = models.PositiveSmallIntegerField()
    tactical = models.PositiveSmallIntegerField()
    physical = models.PositiveSmallIntegerField()
    teamwork = models.PositiveSmallIntegerField()
    feedback = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["session", "player"], name="unique_session_player_evaluation")
        ]


class ProgressReport(models.Model):
    author = models.ForeignKey("auth.User", null=True, on_delete=models.SET_NULL)
    team = models.ForeignKey(Team, null=True, blank=True, on_delete=models.PROTECT, related_name="reports")
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    player = models.ForeignKey(Player, on_delete=models.PROTECT, related_name="progress_reports")
    period_start = models.DateField()
    period_end = models.DateField()
    strengths = models.TextField(blank=True)
    next_steps = models.TextField(blank=True)
    development = models.JSONField(default=dict, blank=True)
    metrics = models.JSONField(default=dict)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class FeedPost(models.Model):
    kind = models.CharField(max_length=12, default="lesson",
                            choices=[("lesson", "آموزش"), ("notice", "اطلاعیه")])
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="feed_posts")
    coach = models.ForeignKey(Coach, on_delete=models.PROTECT, related_name="feed_posts")
    teams = models.ManyToManyField(Team, related_name="feed_posts")
    session = models.ForeignKey(TrainingSession, on_delete=models.PROTECT, null=True, blank=True,
                                related_name="feed_posts")
    title = models.CharField(max_length=150)
    body = models.TextField(blank=True)
    media_url = models.URLField(max_length=1000, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ClubExpense(models.Model):
    team = models.ForeignKey(Team, null=True, blank=True, on_delete=models.PROTECT)
    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="expenses")
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, null=True, blank=True, related_name="expenses")
    coach = models.ForeignKey(Coach, on_delete=models.PROTECT, null=True, blank=True, related_name="expenses")
    title = models.CharField(max_length=150)
    category = models.CharField(max_length=80)
    amount = models.PositiveBigIntegerField(help_text="Toman")
    paid_on = models.DateField()
    reference = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class NotificationBatch(models.Model):
    class Channel(models.TextChoices):
        INTERNAL = "internal", "Internal"
        SMS = "sms", "SMS"
        EMAIL = "email", "Email"

    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="notification_batches")
    teams = models.ManyToManyField(Team, related_name="notification_batches")
    request_id = models.UUIDField(null=True, unique=True)
    channel = models.CharField(max_length=8, choices=Channel.choices)
    title = models.CharField(max_length=150)
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)


class NotificationMessage(models.Model):
    class Status(models.TextChoices):
        QUEUED = "queued", "Queued"
        DELIVERED = "delivered", "Delivered"
        UNLINKED = "unlinked", "Unlinked"
        SENDING = "sending", "Sending"
        SENT = "sent", "Sent"
        FAILED = "failed", "Failed"
        SIMULATED = "simulated", "Simulated"

    batch = models.ForeignKey(NotificationBatch, on_delete=models.PROTECT, related_name="messages")
    player = models.ForeignKey(Player, on_delete=models.PROTECT, related_name="notification_messages")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.QUEUED)
    processed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["batch", "player"], name="unique_notification_batch_player")
        ]


class ClubAccess(models.Model):
    user = models.ForeignKey("auth.User", on_delete=models.CASCADE)
    club = models.ForeignKey(Club, on_delete=models.CASCADE)
    role = models.CharField(max_length=16, choices=[
        ("manager", "مدیر"), ("staff", "کارمند"), ("family", "خانواده")])
    features = models.JSONField(default=list)
    children = models.ManyToManyField(Player, blank=True)
    teams = models.ManyToManyField(Team, blank=True, related_name="assigned_staff")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["club", "user"], name="one_access_per_club")]


class MobileIdentity(models.Model):
    user = models.OneToOneField("auth.User", on_delete=models.CASCADE)
    phone = models.CharField(max_length=11, unique=True)
    verified_at = models.DateTimeField(auto_now_add=True)


class MobileChallenge(models.Model):
    phone = models.CharField(max_length=11, primary_key=True)
    target = models.ForeignKey("auth.User", null=True, on_delete=models.CASCADE)
    digest = models.CharField(max_length=128)
    expires = models.DateTimeField()
    requested = models.DateTimeField()
    window = models.DateTimeField()
    sends = models.PositiveSmallIntegerField(default=1)
    attempts = models.PositiveSmallIntegerField(default=0)


class FeedRead(models.Model):
    post = models.ForeignKey(FeedPost, related_name="receipts", on_delete=models.CASCADE)
    player = models.ForeignKey(Player, on_delete=models.CASCADE)
    user = models.ForeignKey("auth.User", on_delete=models.CASCADE)
    read_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["post", "player", "user"], name="unique_feed_read")
        ]


class InboxItem(models.Model):
    access = models.ForeignKey(ClubAccess, on_delete=models.CASCADE)
    player = models.ForeignKey(Player, on_delete=models.CASCADE)
    event = models.CharField(max_length=128)
    title = models.CharField(max_length=200)
    body = models.TextField()
    session = models.ForeignKey(TrainingSession, null=True, on_delete=models.CASCADE)
    post = models.ForeignKey(FeedPost, null=True, on_delete=models.CASCADE)
    invoice = models.ForeignKey(Invoice, null=True, on_delete=models.CASCADE)
    batch = models.ForeignKey(NotificationBatch, null=True, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True)
    retired = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["access", "player", "event"], name="unique_inbox_event")
        ]


class SkillTest(models.Model):
    club = models.ForeignKey(Club, on_delete=models.PROTECT)
    label = models.CharField(max_length=60)
    unit = models.CharField(max_length=24)
    lower = models.BooleanField(default=False)
    minimum = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    maximum = models.DecimalField(max_digits=10, decimal_places=2)
    protocol = models.CharField(max_length=300, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["club", "label"], name="unique_club_skill"),
            models.CheckConstraint(condition=models.Q(maximum__gt=models.F("minimum")), name="skill_range"),
        ]


class Drill(models.Model):
    """Immutable edition. Personal targets belong only to a scheduled block."""
    club = models.ForeignKey(Club, on_delete=models.CASCADE)
    author = models.ForeignKey("auth.User", null=True, on_delete=models.SET_NULL)
    design = models.JSONField()


class DrillBlock(models.Model):
    position = models.PositiveIntegerField(default=0)
    session = models.ForeignKey(TrainingSession, on_delete=models.CASCADE)
    drill = models.ForeignKey(Drill, on_delete=models.PROTECT)
    phase = models.PositiveSmallIntegerField()
    minutes = models.PositiveSmallIntegerField()
    report = models.ForeignKey(ProgressReport, null=True, on_delete=models.CASCADE)
    shared = models.BooleanField(default=False)


class WorkDraft(models.Model):
    user = models.ForeignKey("auth.User", on_delete=models.CASCADE)
    club = models.ForeignKey(Club, on_delete=models.CASCADE)
    kind = models.CharField(max_length=12)
    target = models.PositiveBigIntegerField()
    payload = models.JSONField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "club", "kind", "target"],
                                               name="private_work_draft")]


class PracticeReply(models.Model):
    session = models.ForeignKey(TrainingSession, on_delete=models.CASCADE)
    player = models.ForeignKey(Player, on_delete=models.CASCADE)
    version = models.PositiveIntegerField()
    attending = models.BooleanField()
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["session", "player", "version"],
                                               name="one_reply_per_schedule")]
