from django.contrib.auth.models import User
from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from .models import Club, Branch, Season, Team, Player, Membership, NotificationMessage


class NotificationTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(User.objects.create_superuser("operator"))
        self.today = timezone.localdate()
        self.club = Club.objects.create(name="A")
        branch = Branch.objects.create(club=self.club, name="North")
        season = Season.objects.create(club=self.club, name="Season",
            start_date=self.today - timedelta(days=30), end_date=self.today + timedelta(days=30))
        self.teams = [Team.objects.create(branch=branch, season=season, name=n, age_group=12)
                      for n in ("First", "Second")]
        self.player = Player.objects.create(club=self.club, full_name="Player", birth_date="2014-01-01")
        for team in self.teams:
            Membership.objects.create(player=self.player, team=team, start_date=self.today)
        self.payload = {"club": self.club.id, "teams": [t.id for t in self.teams],
                        "channel": "sms", "title": "Training", "body": "Practice tomorrow"}

    def test_queue_deduplicates_and_simulation_is_repeatable(self):
        response = self.api.post("/api/notification-batches/", self.payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        batch = response.json()
        self.assertEqual(len(batch["messages"]), 1)
        self.assertEqual(batch["messages"][0]["status"], "queued")
        url = f"/api/notification-batches/{batch['id']}/simulate/"
        first = self.api.post(url, {}, format="json").json()["messages"][0]
        self.assertEqual(first["status"], "simulated")
        self.assertIsNotNone(first["processed_at"])
        self.assertEqual(self.api.post(url, {}, format="json").json()["messages"][0], first)

    def test_only_active_members_are_snapshotted(self):
        past = Player.objects.create(club=self.club, full_name="Past", birth_date="2014-01-01")
        future = Player.objects.create(club=self.club, full_name="Future", birth_date="2014-01-01")
        Membership.objects.create(player=past, team=self.teams[0],
            start_date=self.today - timedelta(days=10), end_date=self.today - timedelta(days=1))
        Membership.objects.create(player=future, team=self.teams[0], start_date=self.today + timedelta(days=1))
        response = self.api.post("/api/notification-batches/", {**self.payload, "channel": "email"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual([m["player"] for m in response.json()["messages"]], [self.player.id])
        Membership.objects.filter(player=self.player).delete()
        self.assertEqual(NotificationMessage.objects.count(), 1)

    def test_invalid_batch_does_not_create_messages(self):
        other = Club.objects.create(name="B")
        for change in ({"club": other.id}, {"teams": []}, {"body": " "}, {"channel": "other"}):
            response = self.api.post("/api/notification-batches/", {**self.payload, **change}, format="json")
            self.assertEqual(response.status_code, 400, response.data)
        Membership.objects.all().delete()
        response = self.api.post("/api/notification-batches/", self.payload, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(NotificationMessage.objects.count(), 0)

    def test_preview_is_unique_and_read_only(self):
        from .models import NotificationBatch
        url = "/api/notification-batches/preview/"
        result = self.api.post(url, self.payload, format="json")
        self.assertEqual(result.json(), [{"id": self.player.pk, "full_name": "Player"}])
        other = Club.objects.create(name="B")
        self.assertEqual(self.api.post(url, {**self.payload, "club": other.pk}, format="json").status_code, 400)
        Membership.objects.all().delete()
        self.assertEqual(self.api.post(url, self.payload, format="json").json(), [])
        self.assertFalse(NotificationBatch.objects.exists())
        self.assertFalse(NotificationMessage.objects.exists())
