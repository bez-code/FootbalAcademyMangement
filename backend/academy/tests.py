from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Club, Branch, Season, Team, Player, Membership


class AcademyFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(User.objects.create_superuser("operator"))
        self.club = Club.objects.create(name="Club A")
        self.branch = Branch.objects.create(club=self.club, name="North")
        self.season = Season.objects.create(club=self.club, name="Season",
                                            start_date="2026-03-21", end_date="2027-03-20")
        self.team = Team.objects.create(branch=self.branch, season=self.season,
                                        name="U12 A", age_group=12)
        self.player = Player.objects.create(club=self.club, full_name="Test Player",
                                            birth_date="2014-05-12")

    def test_player_can_join_two_teams(self):
        other = Team.objects.create(branch=self.branch, season=self.season, name="U12 B", age_group=12)
        for team, kind in [(self.team, "primary"), (other, "guest")]:
            result = self.client.post("/api/memberships/", {
                "player": self.player.id, "team": team.id, "kind": kind, "start_date": "2026-04-01"}, format="json")
            self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(Membership.objects.filter(player=self.player).count(), 2)

    def test_membership_rejects_different_clubs(self):
        other = Club.objects.create(name="Club B")
        player = Player.objects.create(club=other, full_name="Other", birth_date="2014-05-12")
        response = self.client.post("/api/memberships/", {
            "player": player.id, "team": self.team.id, "start_date": "2026-04-01"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Membership.objects.filter(player=player).exists())

    def test_duplicate_membership_rejected(self):
        payload = {"player": self.player.id, "team": self.team.id, "start_date": "2026-04-01"}
        self.assertEqual(self.client.post("/api/memberships/", payload, format="json").status_code, 201)
        self.assertEqual(self.client.post("/api/memberships/", payload, format="json").status_code, 400)

    def test_team_rejects_season_from_other_club(self):
        other = Club.objects.create(name="Club B")
        season = Season.objects.create(club=other, name="Other", start_date="2026-03-21", end_date="2027-03-20")
        response = self.client.post("/api/teams/", {"branch": self.branch.id, "season": season.id,
                                                    "name": "Invalid", "age_group": 12}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_summary_counts_unique_players(self):
        response = self.client.get("/api/summary/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["players"], 1)

    def test_season_dates_are_validated(self):
        response = self.client.post("/api/seasons/", {"club": self.club.id, "name": "Invalid",
            "start_date": "2027-03-20", "end_date": "2026-03-21"}, format="json")
        self.assertEqual(response.status_code, 400)
