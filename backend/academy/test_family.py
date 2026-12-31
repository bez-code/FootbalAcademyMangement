from datetime import datetime
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Club, ClubAccess, Player, TrainingSession


class FamilyTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo")
        cls.a, cls.b, _, _, cls.c = Player.objects.order_by("id")[:5]
        cls.grant = ClubAccess.objects.create(user=User.objects.create_user("parent"),
                                              role="family", club=cls.a.club)
        cls.grant.children.set([cls.a, cls.b])

    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(self.grant.user)
        self.client.credentials(HTTP_X_CLUB=str(self.a.club_id))

    def url(self, player):
        return f"/api/family/players/{player.pk}/"

    def test_isolation(self):
        self.assertEqual(self.client.get(self.url(self.c)).status_code, 404)
        self.assertEqual(self.client.post(self.url(self.a)).status_code, 405)
        self.grant.children.remove(self.a)
        self.assertEqual(self.client.get(self.url(self.a)).status_code, 404)
        self.client.credentials(HTTP_X_CLUB=str(Club.objects.create(name="Other").pk))
        self.assertEqual(self.client.get(self.url(self.b)).status_code, 403)

    def test_fees_and_publication(self):
        first = self.client.get(self.url(self.a)).json()
        self.assertEqual(first["balance"], 400000)
        self.assertEqual(first["fees"][0]["paid"], 800000)
        self.assertEqual(len(first["reports"]), 1)
        self.assertEqual(self.client.get(self.url(self.b)).json()["balance"], 0)
        self.grant.children.add(self.c)
        child = self.client.get(self.url(self.c)).json()
        self.assertEqual(child["fees"], [])
        self.assertEqual(child["reports"], [])

    def test_schedule_and_attendance(self):
        zone = ZoneInfo("Asia/Tehran")
        guest = self.a.memberships.get(kind="guest")
        guest.end_date = datetime(2026, 4, 20).date()
        guest.save()
        for month, day in [(3, 31), (4, 1), (4, 20), (4, 21)]:
            TrainingSession.objects.create(team=guest.team, coach=TrainingSession.objects.first().coach,
                title=str(day), duration_minutes=60, starts_at=datetime(2026, month, day, 1, tzinfo=zone))
        with patch("academy.family.timezone.now", return_value=datetime(2026, 4, 15, tzinfo=zone)):
            data = self.client.get(self.url(self.a)).json()
        self.assertEqual([x["title"] for x in data["schedule"]], ["20"])
        self.assertEqual([x["status"] for x in data["history"]], ["present", "unknown"])
