from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Club, ClubAccess, Drill, ProgressReport, TrainingSession


class DrillTests(TestCase):
    def setUp(self):
        call_command("seed_demo")
        self.session = TrainingSession.objects.first()
        team = self.session.team
        club = team.branch.club
        self.coach = ClubAccess.objects.create(user=User.objects.create_user("trainer"),
            role="staff", club=club, features=["training"])
        self.coach.teams.add(team)
        self.client = APIClient()
        self.client.credentials(HTTP_X_CLUB=str(club.pk))
        self.client.force_authenticate(self.coach.user)
        self.design = dict(title="pass", level="A", age="U11", category="attack", skill="pass",
            intensity="low", area="10m", steps="play", tips="look", players=2, minutes=10,
            frames=[[dict(id=1, kind="ball", x=1, y=1, ex=1, ey=1)]])
        drill = self.client.post("/api/drills/", self.design, format="json")
        self.assertEqual(drill.status_code, 201)
        self.payload = dict(session=self.session.pk, drill=drill.data["id"], minutes=31,
                            phase=1, report=None, shared=True)

    def add(self, code, **changes):
        result = self.client.post("/api/plan/", {**self.payload, **changes}, format="json")
        self.assertEqual(result.status_code, code, result.data)

    def test_bounds_and_scope(self):
        self.design["frames"][0][0]["x"] = 601
        self.assertEqual(self.client.post("/api/drills/", self.design, format="json").status_code, 400)
        other = Drill.objects.create(club=Club.objects.create(name="B"), design={})
        self.assertEqual(len(self.client.get("/api/drills/").data), 1)
        self.add(404, drill=other.pk)
        self.add(201)
        self.add(400)
        self.coach.teams.clear()
        self.add(404)
        self.assertEqual(self.client.get("/api/plan/").data, [])

    def test_private_target(self):
        team = self.session.team
        a, b = [m.player for m in team.memberships.order_by("pk")[:2]]
        report = ProgressReport.objects.create(team=team, player=a, period_start="2026-03-01",
            period_end="2026-03-20", development={"goal":"control"})
        self.add(404, report=report.pk)
        report.status = "published"
        report.save()
        self.add(201, report=report.pk)
        self.add(201, minutes=5, shared=False)
        parent = ClubAccess.objects.create(user=User.objects.create_user("guardian"), club=a.club, role="family")
        parent.children.set([a,b])
        self.client.force_authenticate(parent.user)
        self.assertEqual(self.client.get("/api/drills/").status_code, 403)
        url = "/api/family/players/{}/plan/"
        self.assertEqual([x["goal"] for x in self.client.get(url.format(a.pk)).data], ["control"])
        self.assertEqual(self.client.get(url.format(b.pk)).data, [])
        parent.children.remove(a)
        self.assertEqual(self.client.get(url.format(a.pk)).status_code, 404)

    def test_share_only_reviewed_blocks(self):
        self.add(201, shared=False, minutes=10)
        first = self.client.get('/api/plan/').data[0]['id']
        self.add(201, shared=False, minutes=15)
        url = f"/api/plan/{self.session.pk}/visibility/"

        def change(ids, share=True):
            return self.client.post(url, dict(blocks=ids, shared=share), format="json").status_code

        self.assertEqual(change([first, 99999]), 400)
        self.assertFalse(any(b['shared'] for b in self.client.get('/api/plan/').data))
        self.assertEqual(change([first]), 200)
        self.assertEqual([b['shared'] for b in self.client.get('/api/plan/').data], [True, False])
        self.assertEqual(change([first], False), 200)
        self.coach.teams.clear()
        self.assertEqual(change([first]), 404)

    def test_workspace(self):
        from .models import Invoice
        from django.utils import timezone
        from datetime import timedelta
        url = f"/api/drafts/review/{self.session.pk}/"
        self.assertEqual(self.client.put(url, {"x": 1}, format="json").status_code, 204)
        self.assertEqual(self.client.get(url).data["payload"], {"x": 1})
        other = TrainingSession.objects.get(pk=self.session.pk)
        other.pk = None
        other.team = type(self.session.team).objects.exclude(pk=self.session.team_id).first()
        other.save()
        self.assertEqual(self.client.get(f"/api/drafts/review/{other.pk}/").status_code, 404)
        self.assertEqual(self.client.get("/api/collections/").status_code, 403)
        self.client.force_authenticate(User.objects.create_superuser("workspace"))
        self.assertIsNone(self.client.get(url).data["payload"])
        inv = Invoice.objects.first()
        inv.payments.all().delete()
        inv.installments = 3
        inv.due_on = timezone.localdate()-timedelta(days=inv.interval)
        inv.save()
        inv.payments.create(amount=10, paid_on=timezone.localdate())
        data = self.client.get("/api/collections/?bucket=late").data
        row = next(r for r in data["results"] if r["id"] == inv.pk)
        self.assertEqual(row["due_amount"], inv.schedule[0]["amount"]-10)
        self.assertGreaterEqual(data["today"], inv.schedule[1]["amount"])

    def test_order_and_batch(self):
        self.add(201, minutes=5)
        self.add(201, minutes=8)
        ids = [r["id"] for r in self.client.get("/api/plan/").data]
        url = f"/api/sequence/{self.session.pk}/"
        self.assertEqual(self.client.post(url,{"ids":ids[::-1]},format="json").status_code,204)
        self.assertEqual([r["id"] for r in self.client.get("/api/plan/").data],ids[::-1])
        self.assertEqual(self.client.post(url,{"ids":ids[:1]},format="json").status_code,400)
        from .training import roster_ids
        players = list(roster_ids(self.session))[:2]
        self.assertEqual(len(players),2)
        self.session.evaluations.all().delete()
        for pid in players:
            self.session.attendance.update_or_create(player_id=pid,defaults={"status":"present"})
        url = f"/api/group-review/{self.session.pk}/"
        payload = dict(players=players,technical=4,tactical=3,physical=5,teamwork=4,feedback="pass")
        self.assertEqual(self.client.post(url,payload,format="json").status_code,200)
        self.assertEqual(self.client.post(url,payload,format="json").status_code,400)
        self.assertEqual(self.session.evaluations.filter(author=self.coach.user).count(),2)
