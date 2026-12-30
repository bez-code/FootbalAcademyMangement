from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Club, Player, FeePlan, Invoice, Payment
from .finance import create_invoice, record_payment, FinanceError
from datetime import date


class FinanceTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(User.objects.create_superuser("operator"))
        self.club = Club.objects.create(name="Club A")
        self.player = Player.objects.create(club=self.club, full_name="Test", birth_date="2014-01-01")
        self.plan = FeePlan.objects.create(club=self.club, name="Monthly", kind="monthly", unit_amount=1500000)

    def invoice(self):
        return create_invoice(player=self.player, plan=self.plan, period_start=date(2026, 4, 1),
                              period_end=date(2026, 4, 30), discount=300000)

    def test_partial_payments_and_balance(self):
        invoice = self.invoice()
        record_payment(invoice_id=invoice.id, amount=800000, paid_on=date(2026, 4, 2))
        self.assertEqual(invoice.balance, 400000)
        record_payment(invoice_id=invoice.id, amount=400000, paid_on=date(2026, 4, 3))
        self.assertEqual(invoice.balance, 0)
        data = self.api.get("/api/invoices/").json()[0]
        self.assertEqual((data["total_amount"], data["paid_amount"], data["balance"]), (1200000, 1200000, 0))

    def test_price_snapshot(self):
        invoice = self.invoice()
        self.plan.unit_amount = 2000000
        self.plan.save()
        invoice.refresh_from_db()
        self.assertEqual(invoice.total_amount, 1200000)

    def test_overpayment_and_nonpositive_payment_rejected(self):
        invoice = self.invoice()
        for amount in [0, -1, 1200001]:
            with self.assertRaises(FinanceError):
                record_payment(invoice_id=invoice.id, amount=amount, paid_on=date(2026, 4, 2))
        self.assertEqual(Payment.objects.count(), 0)

    def test_different_club_rejected(self):
        other = Club.objects.create(name="Club B")
        plan = FeePlan.objects.create(club=other, name="Other", kind="monthly", unit_amount=100)
        response = self.api.post("/api/invoices/", {"player": self.player.id, "plan": plan.id,
            "period_start": "2026-04-01", "period_end": "2026-04-30"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Invoice.objects.count(), 0)

    def test_discount_and_period_validated(self):
        payload = {"player": self.player.id, "plan": self.plan.id, "period_start": "2026-04-01",
                   "period_end": "2026-04-30", "discount": 1500001}
        self.assertEqual(self.api.post("/api/invoices/", payload, format="json").status_code, 400)
        payload.update(discount=0, period_end="2026-03-01")
        self.assertEqual(self.api.post("/api/invoices/", payload, format="json").status_code, 400)

    def test_session_package_requires_session_count(self):
        response = self.api.post("/api/fee-plans/", {"club": self.club.id, "name": "Pack",
            "kind": "sessions", "unit_amount": 800000}, format="json")
        self.assertEqual(response.status_code, 400)
        response = self.api.post("/api/fee-plans/", {"club": self.club.id, "name": "Pack",
            "kind": "sessions", "unit_amount": 800000, "sessions_per_package": 8}, format="json")
        self.assertEqual(response.status_code, 201)

    def test_finance_summary_scoped_by_club(self):
        invoice = self.invoice()
        record_payment(invoice_id=invoice.id, amount=800000, paid_on=date(2026, 4, 2))
        other = Club.objects.create(name="Club B")
        player = Player.objects.create(club=other, full_name="Other", birth_date="2014-01-01")
        plan = FeePlan.objects.create(club=other, name="Other", kind="custom", unit_amount=100)
        create_invoice(player=player, plan=plan, period_start=date(2026, 4, 1), period_end=date(2026, 4, 30))
        result = self.api.get("/api/finance-summary/", {"club": self.club.id}).json()
        self.assertEqual((result["invoiced"], result["paid"], result["outstanding"]), (1200000, 800000, 400000))
        self.assertEqual(self.api.get("/api/finance-summary/", {"club": "bad"}).status_code, 400)

    def test_payment_api_records_and_rejects_excess(self):
        invoice = self.invoice()
        payload = {"invoice": invoice.id, "amount": 800000, "paid_on": "2026-04-02"}
        self.assertEqual(self.api.post("/api/payments/", payload, format="json").status_code, 201)
        self.assertEqual(self.api.post("/api/payments/", payload, format="json").status_code, 400)
        self.assertEqual(Payment.objects.count(), 1)
