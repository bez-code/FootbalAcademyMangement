from django.contrib.auth.models import User
from datetime import datetime
from zoneinfo import ZoneInfo
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Club, Branch, Season, Team, Coach, TrainingSession


class FeedTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(User.objects.create_superuser("operator"))
        self.club = Club.objects.create(name="A")
        branch = Branch.objects.create(club=self.club, name="North")
        season = Season.objects.create(club=self.club, name="Season",
                                       start_date="2026-03-21", end_date="2027-03-20")
        self.teams = [Team.objects.create(branch=branch, season=season, name=name, age_group=12)
                      for name in ("First", "Second", "Third")]
        self.coach = Coach.objects.create(club=self.club, name="Coach")
        self.session = TrainingSession.objects.create(team=self.teams[0], coach=self.coach, title="Pass",
            starts_at=datetime(2026, 4, 10, 16, tzinfo=ZoneInfo("Asia/Tehran")))
        self.payload = {"club": self.club.id, "coach": self.coach.id,
                        "teams": [t.id for t in self.teams[:2]], "session": self.session.id,
                        "title": "Pass practice", "body": "Practice in pairs"}

    def test_draft_publish_and_team_audience(self):
        response = self.api.post("/api/feed-posts/", self.payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        post = response.json()
        self.assertEqual(post["status"], "draft")
        self.assertEqual(self.api.get("/api/team-feed/", {"team": self.teams[0].id}).json(), [])
        url = f"/api/feed-posts/{post['id']}/publish/"
        published = self.api.post(url, {}, format="json").json()
        self.assertEqual(published["status"], "published")
        self.assertEqual(self.api.post(url, {}, format="json").json()["published_at"], published["published_at"])
        for team in self.teams[:2]:
            rows = self.api.get("/api/team-feed/", {"team": team.id}).json()
            self.assertEqual([r["id"] for r in rows], [post["id"]])
        self.assertEqual(self.api.get("/api/team-feed/", {"team": self.teams[2].id}).json(), [])

    def test_club_and_session_consistency(self):
        other = Club.objects.create(name="B")
        other_coach = Coach.objects.create(club=other, name="Other")
        branch = Branch.objects.create(club=other, name="South")
        season = Season.objects.create(club=other, name="Season", start_date="2026-03-21", end_date="2027-03-20")
        team = Team.objects.create(branch=branch, season=season, name="Other", age_group=12)
        for change in ({"coach": other_coach.id}, {"teams": [team.id]},
                       {"teams": [self.teams[1].id]}):
            response = self.api.post("/api/feed-posts/", {**self.payload, **change}, format="json")
            self.assertEqual(response.status_code, 400, response.data)

    def test_content_and_audience_validation(self):
        for change in ({"body": "", "media_url": ""}, {"teams": []}, {"media_url": "ftp://example.com/file"}):
            response = self.api.post("/api/feed-posts/", {**self.payload, **change}, format="json")
            self.assertEqual(response.status_code, 400, response.data)
        response = self.api.post("/api/feed-posts/", {**self.payload, "body": "",
            "media_url": "https://example.com/practice"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(self.api.get("/api/team-feed/").status_code, 400)
        self.assertEqual(self.api.get("/api/team-feed/", {"team": 999999}).status_code, 400)
