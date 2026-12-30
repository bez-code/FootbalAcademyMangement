from django.contrib.auth.models import User
from datetime import date
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Club, Branch, Coach, ClubExpense, Player, FeePlan
from .finance import create_invoice, record_payment


class ExpenseTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(User.objects.create_superuser("operator"))
        self.club = Club.objects.create(name="A")
        self.branch = Branch.objects.create(club=self.club, name="North")
        self.coach = Coach.objects.create(club=self.club, name="Coach")
        self.other = Club.objects.create(name="B")
        self.other_branch = Branch.objects.create(club=self.other, name="South")
        self.other_coach = Coach.objects.create(club=self.other, name="Other")
        self.payload = {"club": self.club.id, "branch": self.branch.id, "coach": self.coach.id,
                        "title": "Training equipment", "category": "Equipment",
                        "amount": 200000, "paid_on": "2026-04-02"}

    def test_create_and_list_expense(self):
        response = self.api.post("/api/expenses/", self.payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.json()["branch_name"], "North")
        self.assertEqual(response.json()["coach_name"], "Coach")
        self.assertEqual(len(self.api.get("/api/expenses/").json()), 1)

    def test_optional_links_and_invalid_values(self):
        for change in ({"amount": 0}, {"amount": -1}, {"branch": self.other_branch.id},
                       {"coach": self.other_coach.id}):
            response = self.api.post("/api/expenses/", {**self.payload, **change}, format="json")
            self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(ClubExpense.objects.count(), 0)
        response = self.api.post("/api/expenses/", {**self.payload, "branch": None, "coach": None}, format="json")
        self.assertEqual(response.status_code, 201, response.data)

    def test_summary_separates_receivables_and_expenses_by_club(self):
        player = Player.objects.create(club=self.club, full_name="Player", birth_date="2014-01-01")
        plan = FeePlan.objects.create(club=self.club, name="Monthly", kind="monthly", unit_amount=1500000)
        invoice = create_invoice(player=player, plan=plan, period_start=date(2026, 4, 1),
                                 period_end=date(2026, 4, 30))
        record_payment(invoice_id=invoice.id, amount=800000, paid_on=date(2026, 4, 2))
        self.api.post("/api/expenses/", self.payload, format="json")
        self.api.post("/api/expenses/", {**self.payload, "club": self.other.id,
            "branch": None, "coach": None, "amount": 50000}, format="json")
        result = self.api.get("/api/finance-summary/", {"club": self.club.id}).json()
        self.assertEqual((result["invoiced"], result["paid"], result["outstanding"],
                          result["expenses"], result["tuition_net"]), (1500000, 800000, 700000, 200000, 600000))
        self.assertEqual(self.api.get("/api/finance-summary/").json()["expenses"], 250000)
