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
        following = create_report(player=self.player, team=self.session.team,
                                  period_start=date(2026, 5, 1), period_end=date(2026, 5, 30))
        self.assertEqual(following.metrics["previous"]["start"], "2026-04-01")
        self.assertEqual(following.metrics["previous"]["attendance"]["late"], 1)
        self.assertEqual(following.metrics["previous"]["scores"]["technical"], 4)
        self.assertEqual(following.metrics["evaluation_count"], 0)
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

    def test_scoped_profile_and_records(self):
        from .models import ClubAccess, SkillTest
        club = self.player.club
        manager = User.objects.create_user("director")
        ClubAccess.objects.create(user=manager, club=club, role="manager")
        self.api.force_authenticate(manager)
        self.api.credentials(HTTP_X_CLUB=str(club.pk))
        data = dict(label="Agility", unit="s", maximum=30, lower=True)
        url = "/api/skill-tests/"
        self.assertEqual(self.api.post(url, dict(data, minimum=40)).status_code, 400)
        key = self.api.post(url, data).json()["key"]
        self.assertEqual(self.api.post(url, data).status_code, 400)
        foreign = SkillTest.objects.create(club=Club.objects.create(name="B"), **data)
        self.assertEqual(len(self.api.get(url).json()), 1)
        coach = User.objects.create_user("trainer")
        access = ClubAccess.objects.create(user=coach, club=club, role="staff", features=["training"])
        path = f"/api/players/{self.player.pk}/profile/"
        self.api.force_authenticate(coach)
        self.assertEqual(self.api.get(path).status_code, 404)
        access.teams.add(self.session.team)
        self.assertEqual(self.api.post(url, data).status_code, 403)
        create_evaluation(session=self.session, player=self.player, **self.scores)
        report = create_report(player=self.player, team=self.session.team,
            period_start=date(2026, 4, 1), period_end=date(2026, 4, 30))
        def save(values):
            return self.api.post(f"/api/progress-reports/{report.id}/narrative/",
                dict(strengths="pass", next_steps="play", development=values), format="json")
        self.assertEqual(save({key:31}).status_code, 400)
        self.assertEqual(save({f"custom_{foreign.pk}":2}).status_code, 400)
        self.assertEqual(save({key:0}).status_code, 200)
        group = self.api.get(path).json()["groups"][0]
        self.assertEqual(group["samples"][0]["values"], [4,3,4,5])
        self.assertEqual(group["records"], [])
        self.guardian()
        self.assertEqual(self.api.get(path).status_code, 403)
        family = path.replace("/api/", "/api/family/")
        self.assertEqual(self.api.get(family).json()["groups"][0]["samples"], [])
        publish_report(report.pk)
        profile = self.api.get(family).json()
        self.assertEqual(profile["groups"][0]["records"][0]["values"][key], 0)
        self.assertEqual(profile["groups"][0]["samples"][0]["values"], [4,3,4,5])
        self.assertEqual([d["key"] for d in profile["tests"]], [key])
        self.assertEqual(self.api.get(url).status_code, 403)

    def test_profile_splits_teams_and_excludes_sessions_outside_season(self):
        team = self.session.team
        other = Team.objects.create(branch=team.branch, season=team.season, name="B", age_group=12)
        Membership.objects.create(player=self.player, team=other, start_date=date(2026, 4, 1))
        from .models import PlayerEvaluation
        for squad, year, value in [(team, 2026, 3), (other, 2026, 4), (team, 2027, 5)]:
            session = TrainingSession.objects.create(team=squad, coach=self.session.coach, title="trial",
                starts_at=datetime(year, 4, 15, 10, tzinfo=ZoneInfo("Asia/Tehran")))
            PlayerEvaluation.objects.create(session=session, player=self.player,
                **dict(self.scores, technical=value))
        groups = self.api.get(f"/api/players/{self.player.pk}/profile/").json()["groups"]
        self.assertEqual({g["team"]:[s["values"][0] for s in g["samples"]] for g in groups},
                         {"U12":[3], "B":[4]})
