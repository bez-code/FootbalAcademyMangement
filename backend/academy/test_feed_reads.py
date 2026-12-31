from datetime import timedelta

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import ClubAccess, FeedPost, FeedRead, Membership, Player


class FamilyFeedTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo")
        Membership.objects.update(start_date=timezone.localdate()-timedelta(days=1))
        cls.a, cls.b, cls.other = Player.objects.order_by("pk")[:3]
        cls.post = FeedPost.objects.get(status="published")
        cls.draft = FeedPost.objects.get(status="draft")
        cls.parent = ClubAccess.objects.create(user=User.objects.create_user("parent"),
                                               club=cls.a.club, role="family")
        cls.parent.children.set([cls.a, cls.b])

    def setUp(self):
        self.client = APIClient()
        self.client.credentials(HTTP_X_CLUB=str(self.a.club_id))
        self.client.force_authenticate(self.parent.user)
        self.url = f"/api/family/players/{self.a.pk}/"
        self.read = f"{self.url}feed/{self.post.pk}/read/"
        self.stats = f"/api/feed-posts/{self.post.pk}/reads/"

    def test_confirm_once_per_child(self):
        items = self.client.get(self.url).json()["feed"]
        self.assertEqual([p["id"] for p in items], [self.post.pk])
        self.assertIsNone(items[0]["read_at"])
        first = self.client.post(self.read)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json(), self.client.post(self.read).json())
        self.assertEqual(FeedRead.objects.count(), 1)
        self.assertTrue(self.client.get(self.url).json()["feed"][0]["read_at"])
        sibling = self.client.get(f"/api/family/players/{self.b.pk}/").json()
        self.assertIsNone(sibling["feed"][0]["read_at"])
        self.assertEqual(self.client.get(self.stats).status_code, 403)

    def test_draft_revocation_and_inactive_membership(self):
        self.assertEqual(self.client.post(f"{self.url}feed/{self.draft.pk}/read/").status_code, 404)
        self.parent.children.remove(self.a)
        self.assertEqual(self.client.post(self.read).status_code, 404)
        self.parent.children.add(self.a)
        self.a.memberships.update(end_date=timezone.localdate()-timedelta(days=1))
        self.assertEqual(self.client.get(self.url).json()["feed"], [])
        self.assertEqual(self.client.post(self.read).status_code, 404)
        self.assertFalse(FeedRead.objects.exists())

    def test_scoped_roster(self):
        self.client.post(self.read)
        coach = ClubAccess.objects.create(user=User.objects.create_user("coach"),
            club=self.a.club, role="staff", features=["feed"])
        self.client.force_authenticate(coach.user)
        self.assertEqual(self.client.get(self.stats).status_code, 403)
        coach.features.append("training")
        coach.save()
        coach.teams.add(self.post.teams.first())
        self.assertEqual(self.client.get(self.stats).status_code, 404)
        coach.teams.set(self.post.teams.all())
        rows = self.client.get(self.stats).json()
        self.assertEqual(sum(r["id"] == self.a.pk for r in rows), 1)
        self.assertEqual([r["id"] for r in rows if r["read_at"]], [self.a.pk])
        self.assertNotIn(self.other.pk, [r["id"] for r in rows])
