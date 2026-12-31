from django.contrib.auth.models import User
from datetime import date, datetime
from zoneinfo import ZoneInfo
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Club, Branch, Season, Team, Coach, Player, Membership, TrainingSession, ProgressReport
from .training import record_attendance
from .progress import create_evaluation, create_report, publish_report, update_draft, refresh_draft_metrics, ProgressError


class ProgressTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(User.objects.create_superuser("operator"))
        club = Club.objects.create(name="A")
        branch = Branch.objects.create(club=club, name="North")
        season = Season.objects.create(club=club, name="Season", start_date="2026-03-21", end_date="2027-03-20")
        team = Team.objects.create(branch=branch, season=season, name="U12", age_group=12)
        coach = Coach.objects.create(club=club, name="Coach")
        self.player = Player.objects.create(club=club, full_name="Player", birth_date="2014-01-01")
        Membership.objects.create(player=self.player, team=team, start_date=date(2026, 4, 1))
        self.session = TrainingSession.objects.create(team=team, coach=coach, title="Pass",
            starts_at=datetime(2026, 4, 10, 16, tzinfo=ZoneInfo("Asia/Tehran")))
        self.scores = {"technical": 4, "tactical": 3, "physical": 4, "teamwork": 5}

    def report(self):
        return create_report(player=self.player, period_start=date(2026, 4, 1), period_end=date(2026, 4, 30))

    def test_evaluation_and_snapshot_metrics(self):
        create_evaluation(session=self.session, player=self.player, **self.scores)
        record_attendance(session_id=self.session.id, entries=[{"player": self.player.id, "status": "late"}])
        report = self.report()
        self.assertEqual(report.metrics["scores"]["technical"], 4)
        self.assertEqual(report.metrics["attendance"]["late"], 1)
        self.assertEqual(report.metrics["evaluation_count"], 1)
        # Later attendance changes do not rewrite the report snapshot.
        record_attendance(session_id=self.session.id, entries=[{"player": self.player.id, "status": "present"}])
        report.refresh_from_db()
        self.assertEqual(report.metrics["attendance"]["late"], 1)

    def guardian(self):
        from .models import ClubAccess
        user = User.objects.create_user("guardian")
        ClubAccess.objects.create(user=user, club=self.player.club, role="family").children.add(self.player)
        self.api.force_authenticate(user)
        self.api.credentials(HTTP_X_CLUB=str(self.player.club_id))

    def test_development(self):
        report = self.report()
        url = f"/api/progress-reports/{report.pk}/narrative/"
        data = dict(strengths="pass", next_steps="practice")
        for bad in (dict(controls=11), dict(review="2026-04-01"), dict(sprint20=-1)):
            self.assertEqual(self.api.post(url, dict(data, development=bad), format="json").status_code, 400)
        plan = dict(controls=0, juggling=15, sprint20=4.2, goal="pass", review="2026-05-10")
        self.assertEqual(self.api.post(url, dict(data, development=plan), format="json").status_code, 200)
        publish_report(report.pk)
        path = f"/api/family/players/{self.player.pk}/"
        self.assertEqual(self.api.get(path).status_code, 403)
        self.guardian()
        self.assertEqual(self.api.get(path).json()["reports"][0]["development"], plan)

    def test_draft_not_in_family_view(self):
        self.guardian()
        report = self.report()
        self.assertEqual(self.api.get("/api/family-reports/", {"player": self.player.id}).json(), [])
        update_draft(report.id, strengths="Passing", next_steps="Practice")
        publish_report(report.id)
        rows = self.api.get("/api/family-reports/", {"player": self.player.id}).json()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["status"], "published")
        self.assertEqual(rows[0]["strengths"], "Passing")

    def test_published_report_cannot_be_edited(self):
        report = self.report()
        with self.assertRaises(ProgressError):
            publish_report(report.id)
        update_draft(report.id, strengths="Good", next_steps="Practice")
        publish_report(report.id)
        with self.assertRaises(ProgressError):
            update_draft(report.id, strengths="Changed", next_steps="Changed")
        response = self.api.post(f"/api/progress-reports/{report.id}/narrative/",
                                 {"strengths": "Changed", "next_steps": "Changed"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_scores_and_duplicate_evaluation(self):
        payload = {"session": self.session.id, "player": self.player.id, **self.scores}
        self.assertEqual(self.api.post("/api/evaluations/", {**payload, "technical": 6}, format="json").status_code, 400)
        self.assertEqual(self.api.post("/api/evaluations/", payload, format="json").status_code, 201)
        self.assertEqual(self.api.post("/api/evaluations/", payload, format="json").status_code, 400)

    def test_evaluation_requires_session_membership(self):
        other = Player.objects.create(club=self.player.club, full_name="Other", birth_date="2014-01-01")
        response = self.api.post("/api/evaluations/", {"session": self.session.id, "player": other.id,
                                                         **self.scores}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_report_period_and_no_data(self):
        response = self.api.post("/api/progress-reports/", {"player": self.player.id,
            "period_start": "2026-05-01", "period_end": "2026-04-01"}, format="json")
        self.assertEqual(response.status_code, 400)
        report = self.report()
        self.assertIsNone(report.metrics["scores"]["technical"])
        self.assertEqual(report.metrics["evaluation_count"], 0)

    def test_publish_api_and_family_filter(self):
        response = self.api.post("/api/progress-reports/", {"player": self.player.id,
            "period_start": "2026-04-01", "period_end": "2026-04-30",
            "strengths": "Good", "next_steps": "Practice"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        report_id = response.json()["id"]
        self.assertEqual(self.api.post(f"/api/progress-reports/{report_id}/publish/", {}, format="json").status_code, 200)
        other = Player.objects.create(club=self.player.club, full_name="Other", birth_date="2014-01-01")
        self.guardian()
        self.assertEqual(self.api.get("/api/family-reports/", {"player": other.id}).json(), [])
        self.assertEqual(self.api.get("/api/family-reports/").status_code, 400)

    def test_refresh_only_draft_metrics(self):
        report = self.report()
        create_evaluation(session=self.session, player=self.player, **self.scores)
        self.assertEqual(report.metrics["evaluation_count"], 0)
        report = refresh_draft_metrics(report.id)
        self.assertEqual(report.metrics["evaluation_count"], 1)
        update_draft(report.id, strengths="Good", next_steps="Practice")
        publish_report(report.id)
        response = self.api.post(f"/api/progress-reports/{report.id}/refresh_metrics/", {}, format="json")
        self.assertEqual(response.status_code, 400)
