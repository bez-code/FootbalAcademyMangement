from datetime import date, timedelta
from io import BytesIO
from zipfile import ZipFile

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .billing import periods
from .models import (Attendance, BillingRule, Club, ClubAccess, FeePlan,
                     Payment, Player, TrainingSession)


class BillingTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo")
        cls.manager = User.objects.create_user("manager")
        cls.child = Player.objects.order_by("pk").first()
        cls.club = cls.child.club
        cls.team = cls.child.memberships.get(kind="primary").team
        ClubAccess.objects.create(user=cls.manager, role="manager", club=cls.club)
        cls.parent = User.objects.create_user("parent")
        family = ClubAccess.objects.create(user=cls.parent, role="family", club=cls.club)
        family.children.add(cls.child)
        cls.today = timezone.localdate()
        cls.child.memberships.update(start_date=cls.today-timedelta(days=65))

    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(self.manager)
        self.api.credentials(HTTP_X_CLUB=str(self.club.pk))
        self.plan = FeePlan.objects.create(club=self.club, name="Test", kind="course", unit_amount=1001)
        self.payload = dict(plan=self.plan.id, team=self.team.id, player=self.child.pk,
                            start=self.today.isoformat(), end=(self.today+timedelta(days=40)).isoformat())

    def post(self, url, **data):
        return self.api.post(url, data, format="json")

    def rule(self, **fields):
        result = self.post("/api/billing/", **{**self.payload, **fields})
        self.assertEqual(result.status_code, 201, result.data)
        return f"/api/billing/{result.data['id']}/"

    def test_jalali_month_boundaries(self):
        self.assertEqual(list(periods(date(2025, 3, 19), date(2025, 3, 23), date(2025, 3, 22))), [
            (date(2025, 3, 19), date(2025, 3, 20)), (date(2025, 3, 21), date(2025, 3, 23))])

    def test_custom_fourteen_day_schedule(self):
        self.plan.kind = "custom"
        self.plan.save()
        url = self.rule(start=str(self.today-timedelta(days=28)), cycle_days=14, discount=100)
        self.assertEqual(self.post(url+"issue/").data["created"], 3)
        self.assertEqual(self.post(url+"issue/").data["created"], 0)
        self.assertTrue(all(i.total_amount == 901 for i in self.plan.invoices.all()))

    def test_monthly_and_stop(self):
        self.plan.kind = "monthly"
        self.plan.save()
        url = self.rule(start=str(self.today-timedelta(days=40)))
        self.assertGreaterEqual(self.post(url+"issue/").data["created"], 2)
        self.assertEqual(self.post(url+"issue/").data["created"], 0)
        self.assertEqual(self.post("/api/billing/", **self.payload).status_code, 400)
        self.assertEqual(self.post(url+"stop/").status_code, 204)
        self.assertFalse(BillingRule.objects.get().active)

    def test_installments_rounding_and_reminder(self):
        url = self.rule(installments=3, interval=10, percent=10)
        self.assertEqual(self.post(url+"issue/").data["created"], 1)
        invoice = self.plan.invoices.get()
        self.assertEqual([row["amount"] for row in invoice.schedule], [301, 300, 300])
        self.assertEqual(invoice.schedule[1]["due"], self.today+timedelta(days=10))
        self.post("/api/payments/", invoice=invoice.pk, amount=310, paid_on=self.today)
        call_command("send_reminders")
        self.assertFalse(invoice.inboxitem_set.exists())
        self.api.force_authenticate(self.parent)
        fees = self.api.get(f"/api/family/players/{self.child.pk}/").json()["fees"]
        fee = next(f for f in fees if f["id"] == invoice.pk)
        self.assertEqual([row["balance"] for row in fee["schedule"]], [0, 291, 300])

    def test_attendance_and_packages(self):
        session = TrainingSession.objects.first()
        Attendance.objects.all().delete()
        for i, status in enumerate(["present", "late", "absent", "excused", "present"]):
            s = TrainingSession.objects.create(team=self.team, coach=session.coach, title=str(i),
                                               starts_at=timezone.now()-timedelta(days=i+1))
            Attendance.objects.create(session=s, player=self.child, status=status)
        self.payload["start"] = str(self.today-timedelta(days=7))
        for kind, count in (("attendance", 3), ("sessions", 2)):
            plan = FeePlan.objects.create(club=self.club, name=kind, kind=kind, unit_amount=500,
                                          sessions_per_package=2 if kind == "sessions" else None)
            self.rule(plan=plan.pk)
            for _ in range(2):
                call_command("issue_tuition")
            self.assertEqual(plan.invoices.count(), count)

    def test_partial_receipt_retry(self):
        invoice = Payment.objects.first().invoice
        data = dict(invoice=invoice.pk, amount=1, paid_on=str(self.today), reference='partial-1')
        self.assertEqual(self.post('/api/payments/', **data).status_code, 201)
        self.assertEqual(self.post('/api/payments/', **data).status_code, 400)
        self.assertEqual(invoice.payments.filter(reference='partial-1').count(), 1)

    def test_adjustment_history_totals_and_export(self):
        payment = Payment.objects.order_by("pk").first()
        original = payment.amount
        url = f"/api/payments/{payment.pk}/reverse/"
        self.assertEqual(self.post(url, amount=9000000, reason="bad").status_code, 400)
        payment.refresh_from_db()
        self.assertIsNone(payment.reversed_at)
        updated = self.post(url, amount=700000, reason="fix", reference="=1+1")
        self.assertEqual(updated.status_code, 200)
        payment.refresh_from_db()
        self.assertEqual(payment.amount, original)
        self.assertEqual(payment.reversed_by, self.manager)
        self.assertEqual(payment.invoice.balance, 500000)
        self.assertEqual(self.post(url, reason="double").status_code, 400)
        self.assertEqual(self.api.get("/api/finance-summary/").data["outstanding"], 500000)
        report = self.api.get("/api/tuition-report/").json()
        self.assertEqual(sum(r["balance"] for r in report), 500000)
        book = self.api.get("/api/tuition-report/?export=xlsx")
        with ZipFile(BytesIO(book.content)) as xlsx:
            self.assertIn(b"=1+1", xlsx.read("xl/sharedStrings.xml"))
            self.assertNotIn(b"<f>", xlsx.read("xl/worksheets/sheet4.xml"))
            self.assertIn(b"700000", xlsx.read("xl/worksheets/sheet4.xml"))
        self.api.force_authenticate(self.parent)
        fees = self.api.get(f"/api/family/players/{self.child.pk}/").json()["fees"]
        self.assertEqual(fees[0]["balance"], 500000)
        self.api.force_authenticate(self.manager)
        self.assertEqual(self.post(f"/api/payments/{payment.replacement.pk}/reverse/", reason="refund").status_code, 200)
        self.assertEqual(self.api.get("/api/finance-summary/").data["outstanding"], 1200000)

    def test_club_and_family_isolation(self):
        other = Club.objects.create(name="B")
        foreign = FeePlan.objects.create(club=other, name="B", kind="custom", unit_amount=100)
        self.assertEqual(self.post("/api/billing/", **{**self.payload, "plan":foreign.pk}).status_code, 404)
        self.assertEqual(self.api.get(f"/api/tuition-report/?club={other.pk}").status_code, 404)
        self.api.force_authenticate(self.parent)
        self.assertEqual(self.api.get("/api/tuition-report/?export=xlsx").status_code, 403)
        self.assertEqual(self.post("/api/billing/", **self.payload).status_code, 403)
        self.assertEqual(self.post("/api/payments/1/reverse/", reason="no").status_code, 403)

    def test_team_expense_and_invalid_rule(self):
        result = self.post("/api/expenses/", club=self.club.pk, team=self.team.pk,
                           category="A", title="B", amount=10, paid_on=self.today)
        self.assertEqual(result.status_code, 201, result.data)
        rows = self.api.get("/api/tuition-report/").data
        self.assertTrue(any(r["spent"] == 10 and self.team.name in r["team"] for r in rows))
        self.assertEqual(self.post("/api/billing/", **self.payload, discount=1, percent=5).status_code, 400)

    def test_adjacent_monthly_rules_cannot_charge_twice_in_one_solar_month(self):
        from persiantools.jdatetime import JalaliDate
        self.plan.kind = "monthly"
        self.plan.save()
        today = JalaliDate(self.today)
        first = JalaliDate(today.year, today.month, 1).to_gregorian()
        last = first - timedelta(days=1)
        previous = last - timedelta(days=7)
        left = self.rule(start=str(previous), end=str(previous+timedelta(days=2)))
        right = self.rule(start=str(previous+timedelta(days=3)), end=str(last))
        self.assertEqual(self.post(left+"issue/").data["created"], 1)
        self.assertEqual(self.post(right+"issue/").data["created"], 0)

    def test_distinct_fixed_courses_using_same_plan(self):
        first = self.rule(start=str(self.today-timedelta(days=20)), end=str(self.today-timedelta(days=10)))
        second = self.rule()
        self.assertEqual(self.post(first+"issue/").data["created"], 1)
        self.assertEqual(self.post(second+"issue/").data["created"], 1)
