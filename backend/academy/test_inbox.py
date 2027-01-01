from datetime import timedelta
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth.models import User
from django.core.management import call_command, CommandError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from .feed import publish_post
from .finance import record_payment
from .models import (ClubAccess, FeedPost, InboxItem, Invoice, Membership, Player,
                     TrainingSession, NotificationBatch)


class InboxTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo")
        Membership.objects.update(start_date=timezone.localdate()-timedelta(days=10), end_date=None)
        cls.a, cls.b = Player.objects.order_by("pk")[:2]
        cls.club = cls.a.club
        cls.admin = User.objects.create_superuser("operator")
        cls.parents = []
        for name in ("first", "second"):
            link = ClubAccess.objects.create(user=User.objects.create_user(name), club=cls.club, role="family")
            link.children.add(cls.a)
            cls.parents.append(link)
        cls.session = TrainingSession.objects.first()
        cls.session.starts_at = timezone.now() + timedelta(hours=8)
        cls.session.save()
        cls.session.attendance.all().delete()
        cls.session.coach_status = ""
        cls.session.save()
        Invoice.objects.update(period_start=timezone.localdate()-timedelta(days=1))

    def setUp(self):
        self.api = APIClient()
        self.api.credentials(HTTP_X_CLUB=str(self.club.pk))
        self.api.force_authenticate(self.admin)
        self.batch = dict(club=self.club.pk, teams=list(self.a.memberships.values_list("team_id", flat=True)),
                          request_id=str(uuid4()), channel="internal", title="A", body="B")

    def items(self, index=0):
        self.api.force_authenticate(self.parents[index].user)
        response = self.api.get("/api/inbox/")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_batch_and_private_read(self):
        for _ in range(2):
            r = self.api.post("/api/notification-batches/", self.batch, format="json")
            self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(NotificationBatch.objects.count(), 1)
        self.assertEqual({m["status"] for m in r.json()["messages"]}, {"unlinked", "delivered"})
        self.assertEqual(len(self.items()), 1)
        url = f"/api/inbox/{self.items()[0]['id']}/read/"
        self.assertEqual(self.api.post(url).status_code, 204)
        self.assertTrue(self.items()[0]["read_at"])
        self.assertIsNone(self.items(1)[0]["read_at"])
        self.assertEqual(self.api.post(url).status_code, 404)
        self.parents[0].children.clear()
        self.assertFalse(self.items())
        self.api.credentials(HTTP_X_CLUB="999999")
        self.assertEqual(self.api.get("/api/inbox/").status_code, 403)

    def test_publication_once_and_expiry(self):
        post = FeedPost.objects.get(status="draft")
        post.teams.set(self.a.memberships.values_list("team_id", flat=True))
        publish_post(post.pk)
        publish_post(post.pk)
        self.assertEqual(len(self.items()), 1)
        self.a.memberships.update(end_date=timezone.localdate()-timedelta(days=1))
        self.assertFalse(self.items())

    def test_reminders_and_payment(self):
        for _ in range(2):
            call_command("send_reminders")
        self.assertEqual(len(self.items()), 2)
        invoice = self.a.invoices.first()
        record_payment(invoice_id=invoice.pk, amount=invoice.balance, paid_on=timezone.localdate())
        self.assertEqual(len(self.items()), 1)
        self.assertTrue(self.items()[0]["starts_at"])

    def test_reschedule_and_access(self):
        url = f"/api/training-sessions/{self.session.pk}/reschedule/"
        start = (timezone.now()+timedelta(days=3)).isoformat()
        for _ in range(2):
            r = self.api.post(url, {"starts_at": start}, format="json")
            self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(len(self.items()), 1)
        self.assertEqual(self.api.post(url, {"starts_at": start}).status_code, 403)

    @override_settings(NOTIFICATION_PROVIDERS={})
    def test_provider_disabled_and_claimed_once(self):
        self.batch["channel"] = "sms"
        pk = self.api.post("/api/notification-batches/", self.batch, format="json").json()["id"]
        with self.assertRaises(CommandError):
            call_command("dispatch_batch", pk)
        self.assertFalse(InboxItem.objects.exists())
        with override_settings(NOTIFICATION_PROVIDERS={"sms":"fake.send"}), patch(
                "academy.management.commands.dispatch_batch.import_string") as loader:
            loader.return_value.return_value = True
            call_command("dispatch_batch", pk)
            call_command("dispatch_batch", pk)
            self.assertEqual(loader.return_value.call_count, NotificationBatch.objects.get(pk=pk).messages.count())

    def test_response_is_private_and_not_attendance(self):
        from .training import attendance_roster
        url = f"/api/family/{self.a.pk}/reply/{self.session.pk}/"
        self.api.force_authenticate(self.parents[0].user)
        data = {"attending": False, "version": self.session.schedule_version}
        self.assertEqual(self.api.post(url, data, format="json").status_code, 200)
        self.assertFalse(next(p for p in attendance_roster(self.session) if p["player"] == self.a.pk)["attending"])
        self.assertFalse(self.session.attendance.exists())
        self.assertEqual(self.api.post(url, dict(data,version=99), format="json").status_code, 400)
        self.assertEqual(self.api.post(f"/api/family/{self.b.pk}/reply/{self.session.pk}/", data, format="json").status_code, 404)
        self.assertEqual(self.api.get("/api/stats/").status_code, 403)
        self.api.force_authenticate(self.admin)
        self.assertEqual(self.api.get("/api/stats/").data[0]["kind"], "club")
        self.assertEqual(self.api.get(f"/api/coach-card/{self.session.coach_id}/").status_code, 200)
        self.assertEqual(self.api.post(f"/api/insurance/{self.a.pk}/", {"until":"2028-02-01"}).status_code, 200)

    def test_reminder_window(self):
        self.session.starts_at = timezone.now()+timedelta(hours=12)
        self.session.save()
        call_command("send_reminders",hours=8)
        self.assertFalse(InboxItem.objects.filter(session=self.session).exists())
        call_command("send_reminders",hours=24)
        self.assertTrue(InboxItem.objects.filter(session=self.session).exists())
        self.api.force_authenticate(self.parents[0].user)
        url = f"/api/family/{self.a.pk}/reply/{self.session.pk}/"
        data = {"attending":True,"version":self.session.schedule_version}
        self.assertEqual(self.api.post(url,data,format="json").status_code,200)
        call_command("send_reminders")
        self.assertFalse(InboxItem.objects.filter(session=self.session,player=self.a,retired=False).exists())
        self.session.starts_at = timezone.now()-timedelta(minutes=1)
        self.session.save()
        self.assertEqual(self.api.post(url,data,format="json").status_code,400)

    def test_member_and_coverage(self):
        data = {"club":self.club.pk,"birth_date":"2016-01-02","full_name":"sample"}
        self.assertEqual(self.api.post("/api/players/",data).status_code,400)
        data["insurance_until"] = "2029-01-01"
        self.assertEqual(self.api.post("/api/players/",data).status_code,201)
        url = f"/api/membership-end/{self.a.memberships.first().pk}/"
        self.assertEqual(self.api.post(url,{"end_date":"2000-01-01"}).status_code,400)
        self.assertEqual(self.api.post(url,{"end_date":timezone.localdate()}).status_code,200)
