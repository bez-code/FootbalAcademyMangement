from django.contrib.auth.models import User
from datetime import date, datetime
from zoneinfo import ZoneInfo
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Club, Branch, Season, Team, Player, Membership, Coach, TrainingSession, Attendance
from .training import attendance_roster, record_attendance, TrainingError


class TrainingTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(User.objects.create_superuser("operator"))
        self.club = Club.objects.create(name="A")
        branch = Branch.objects.create(club=self.club, name="North")
        season = Season.objects.create(club=self.club, name="Season", start_date="2026-03-21", end_date="2027-03-20")
        self.team = Team.objects.create(branch=branch, season=season, name="U12", age_group=12)
        self.coach = Coach.objects.create(club=self.club, name="Coach")
        self.session = TrainingSession.objects.create(team=self.team, coach=self.coach, title="Pass",
            starts_at=datetime(2026, 4, 10, 16, tzinfo=ZoneInfo("Asia/Tehran")))
        self.player = Player.objects.create(club=self.club, full_name="Player", birth_date="2014-01-01")
        Membership.objects.create(player=self.player, team=self.team, start_date=date(2026, 4, 1))

    def test_venue_or_coach_conflict_across_teams(self):
        from .scheduling import reserve
        self.session.venue = "Court"
        self.session.save()
        team = Team.objects.create(branch=self.team.branch, season=self.team.season, name="B", age_group=13)
        coach = Coach.objects.create(club=self.club, name="Other")
        start = self.session.starts_at
        with self.assertRaisesRegex(ValueError, "زمین"):
            reserve(team, coach, "court", [start], 10)
        with self.assertRaisesRegex(ValueError, "مربی"):
            reserve(team, self.coach, "Other", [start], 10)
        reserve(team, coach, "Other", [start], 10)

    def test_weekly_conflict_rolls_back_all_slots(self):
        from .serializers import TrainingSessionSerializer
        from rest_framework.exceptions import ValidationError
        data = dict(team=self.team.pk, coach=self.coach.pk, venue="A", title="A",
                    starts_at="2026-04-04T16:30", weekdays=[0, 2, 6], repeat_until="2026-04-10")
        serializer = TrainingSessionSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        with self.assertRaises(ValidationError):
            serializer.save()
        self.assertEqual(TrainingSession.objects.count(), 1)
        serializer = TrainingSessionSerializer(data=dict(data, starts_at="2026-04-04T17:00"))
        serializer.is_valid(raise_exception=True)
        self.assertEqual(serializer.save().created_count, 3)

    def test_roster_uses_membership_dates(self):
        other = Player.objects.create(club=self.club, full_name="Other", birth_date="2014-01-01")
        Membership.objects.create(player=other, team=self.team, start_date=date(2026, 4, 11))
        self.assertEqual([r["player"] for r in attendance_roster(self.session)], [self.player.id])

    def test_record_and_update_player_and_coach(self):
        url = f"/api/training-sessions/{self.session.id}/attendance/"
        response = self.api.post(url, {"entries": [{"player": self.player.id, "status": "late"}],
                                       "coach_status": "present"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.json()["coach_status"], "present")
        self.api.post(url, {"entries": [{"player": self.player.id, "status": "absent"}]}, format="json")
        self.assertEqual(Attendance.objects.count(), 1)
        self.assertEqual(Attendance.objects.get().status, "absent")
        self.assertEqual(self.api.get(url).json()["players"][0]["status"], "absent")

    def test_invalid_batch_is_atomic(self):
        other = Player.objects.create(club=self.club, full_name="Outside", birth_date="2014-01-01")
        with self.assertRaises(TrainingError):
            record_attendance(session_id=self.session.id, entries=[
                {"player": self.player.id, "status": "present"},
                {"player": other.id, "status": "present"}], coach_status="late")
        self.assertEqual(Attendance.objects.count(), 0)
        self.session.refresh_from_db()
        self.assertEqual(self.session.coach_status, "")

    def test_duplicate_and_invalid_status_rejected(self):
        url = f"/api/training-sessions/{self.session.id}/attendance/"
        entry = {"player": self.player.id, "status": "present"}
        self.assertEqual(self.api.post(url, {"entries": [entry, entry]}, format="json").status_code, 400)
        self.assertEqual(self.api.post(url, {"entries": [{**entry, "status": "wrong"}]}, format="json").status_code, 400)

    def test_recorded_player_remains_in_history(self):
        record_attendance(session_id=self.session.id, entries=[{"player": self.player.id, "status": "excused"}])
        Membership.objects.filter(player=self.player).update(end_date=date(2026, 4, 5))
        self.assertEqual(attendance_roster(self.session)[0]["status"], "excused")

    def test_session_requires_coach_from_same_club(self):
        other = Club.objects.create(name="B")
        coach = Coach.objects.create(club=other, name="Other")
        response = self.api.post("/api/training-sessions/", {"team": self.team.id, "coach": coach.id,
            "title": "Invalid", "starts_at": "2026-04-10T16:00:00+03:30"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_session_default_duration(self):
        response = self.api.post("/api/training-sessions/", {"team": self.team.id, "coach": self.coach.id,
            "title": "New", "starts_at": "2026-04-11T16:00:00+03:30"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.json()["duration_minutes"], 60)

    def test_feed_permission_does_not_grant_roster(self):
        from .models import ClubAccess
        staff = User.objects.create_user("editor")
        ClubAccess.objects.create(user=staff, club=self.club, role="staff", features=["feed"])
        self.api.force_authenticate(staff)
        self.api.credentials(HTTP_X_CLUB=str(self.club.pk))
        sessions = self.api.get("/api/training-sessions/")
        self.assertEqual(sessions.status_code, 200)
        self.assertEqual(self.api.get(f"/api/training-sessions/{self.session.pk}/attendance/").status_code, 403)
        self.assertNotIn("training_plan", sessions.json()[0])
