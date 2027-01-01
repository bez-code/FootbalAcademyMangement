"""Six-month simulation on the disposable Django test database."""
import os
import secrets
import subprocess
from contextlib import contextmanager
from datetime import datetime, time, timedelta
from pathlib import Path
from time import perf_counter

from django.contrib.auth.models import User
from django.db import connection
from django.test import LiveServerTestCase, TransactionTestCase, override_settings
from django.urls import re_path
from django.utils import timezone
from django.views.static import serve
from persiantools.jdatetime import JalaliDate
from rest_framework.test import APIClient

from config.urls import urlpatterns as api_urls
from .billing import issue
from .feed import create_post, publish_post
from .inbox import reminders
from .models import (Attendance, BillingRule, Branch, Club, ClubAccess, ClubExpense,
                     Coach, FeePlan, Invoice, Membership, Payment, Player, PlayerEvaluation,
                     ProgressReport, Season, Team, TrainingSession)

frontend = Path(__file__).resolve().parents[2] / "frontend"
urlpatterns = [*api_urls, re_path(r"^(?P<path>.*)$", lambda req, path: serve(
    req, path or "index.html", document_root=frontend / "dist/frontend"))]


@contextmanager
def measure(label, limit=None):
    count = 0

    def track(execute, sql, params, many, context):
        nonlocal count
        count += 1
        return execute(sql, params, many, context)

    started = perf_counter()
    with connection.execute_wrapper(track):
        yield
    if limit is not None and count > limit:
        raise AssertionError(f"{label}: {count} SQL calls exceeds {limit}")
    print(f"{label}: {count} SQL, {(perf_counter()-started)*1000:.0f} ms", flush=True)


def populate(index, password):
    now = JalaliDate(timezone.localdate())
    def boundary(offset):
        yr, m = divmod(now.year * 12 + now.month - 1 + offset, 12)
        return JalaliDate(yr, m + 1, 1).to_gregorian()
    start, end = boundary(-6), boundary(0)-timedelta(days=1)
    club = Club.objects.create(name=f"آکادمی نمونه {index}")
    season = Season.objects.create(club=club, name="نیم‌فصل", start_date=start, end_date=end)
    branches = [Branch.objects.create(club=club, name=name) for name in ("شمال", "جنوب")]
    players = Player.objects.bulk_create([Player(club=club, full_name=f"بازیکن {index} ردیف {i}",
        birth_date="2014-01-01") for i in range(500)])
    manager = User.objects.create_user(f"manager{index}", password=password)
    ClubAccess.objects.create(user=manager, club=club, role="manager")
    family = User.objects.create_user(f"family{index}", password=password)
    parent = ClubAccess.objects.create(user=family, club=club, role="family")
    parent.children.set(players[:2])
    coach_user = User.objects.create_user(f"coach{index}", password=password)
    grant = ClubAccess.objects.create(user=coach_user, club=club, role="staff", features=["training", "feed"])
    rates = [1000000+index*10000, 100000, 700000]
    plans = [FeePlan.objects.create(club=club, kind=kind, name=name, unit_amount=rate,
                sessions_per_package=8 if kind=="sessions" else None)
             for kind, name, rate in zip(["monthly","attendance","sessions"], ["ماهانه","حضوری","بسته"], rates)]
    for i in range(10):
        team = Team.objects.create(branch=branches[i//5], season=season, age_group=12, name=f"تیم {i}")
        coach = Coach.objects.create(club=club, name=f"مربی {index} ردیف {i}")
        if i == 0:
            grant.teams.add(team)
        roster = players[i*50:i*50+50]+players[((i+9)%10)*50:((i+9)%10)*50+5]
        Membership.objects.bulk_create([Membership(player=p, team=team, start_date=start,
            kind="primary" if j<50 else "guest") for j,p in enumerate(roster)])
        sessions = TrainingSession.objects.bulk_create([
            TrainingSession(team=team, coach=coach, title=f"تمرین {m+7} نوبت {j+1}",
                starts_at=timezone.make_aware(datetime.combine(boundary(m)+timedelta(days=3*j), time(16))))
            for m in range(-6,0) for j in range(8)])
        Attendance.objects.bulk_create([Attendance(session=s, player=p,
            status=("absent" if j%8==7 else "late" if j%8==6 else "present"))
            for j,s in enumerate(sessions) for p in roster])
        PlayerEvaluation.objects.bulk_create([PlayerEvaluation(session=sessions[0],player=p,
            technical=4,tactical=3,physical=4,teamwork=5) for p in roster])
        ProgressReport.objects.bulk_create([ProgressReport(player=p,team=team,period_start=start,
            period_end=end,status="published",published_at=timezone.now(),strengths="پیش از دریافت پاس، موقعیت هم‌تیمی را بررسی می‌کند.",
            next_steps="در هر جلسه دو دور دریافت پاس با هر دو پا و حرکت به فضای آزاد.",
            development=dict(goal="کنترل اول به سمت فضای آزاد", criterion="۸ کنترل جهت‌دار از ۱۰ پاس",
                juggling=18, controls=7, sprint20=4.25, review=boundary(1).isoformat())) for p in roster[:50]])
        post = create_post(club=club, coach=coach, teams=[team], title=f"آموزش تیم {i}",body="تمرین پاس")
        publish_post(post.pk)
        BillingRule.objects.create(team=team, plan=plans[max(0,i-7)], start=start, end=end,
                                   percent=10, installments=2, interval=14)
        ClubExpense.objects.bulk_create([ClubExpense(team=team, club=club, branch=team.branch,
            title="اجاره زمین",category="زمین",amount=200000,paid_on=boundary(m)) for m in range(-6,0)])
    # Eight fixed teams, 42 chargeable sessions and six packs per member.
    expected = 55*(8*6*rates[0]+42*rates[1]+6*rates[2])*9//10
    return club, manager, family, coach_user, players, expected


@override_settings(ROOT_URLCONF=__name__, STATIC_URL="/static/", MEDIA_URL="/media/")
class Simulation(LiveServerTestCase if os.getenv("SCALE_BROWSER") else TransactionTestCase):
    def test_six_months(self):
        password = secrets.token_urlsafe(18)
        with measure("seed"):
            clubs = [populate(i,password) for i in range(3)]
        self.assertEqual(Attendance.objects.count(), 79200)
        rules = list(BillingRule.objects.values_list("pk",flat=True))
        with measure("issue", 1500):
            self.assertEqual(sum(issue(pk) for pk in rules), 15840)
        with measure("repeat", 500):
            self.assertEqual(sum(issue(pk) for pk in rules), 0)
        with measure("pay"):
            Payment.objects.bulk_create([Payment(invoice=i, amount=i.total_amount//2,
                paid_on=i.period_start,reference=f"test-{i.pk}") for i in Invoice.objects.all()])
        with measure("reminders"):
            reminders()
        for index,(club, manager, family, coach, players, billed) in enumerate(clubs):
            other = clubs[(index+1)%3]
            api = APIClient()
            api.credentials(HTTP_X_CLUB=str(club.pk))
            api.force_authenticate(manager)
            with measure(f"summary {index}"):
                summary = api.get("/api/finance-summary/").json()
                self.assertEqual(summary,dict(invoiced=billed,paid=billed//2,outstanding=billed//2,
                    expenses=12000000,tuition_net=billed//2-12000000,unit="toman"))
            with measure(f"report {index}"):
                rows = api.get("/api/tuition-report/").json()
                for key,amount in [("billed",billed),("paid",billed//2),("balance",billed//2),("spent",12000000)]:
                    self.assertEqual(sum(r[key] for r in rows),amount)
            if index == 0:
                for resource in ["invoices","payments","training-sessions","evaluations","progress-reports"]:
                    with measure(resource, 8):
                        response=api.get(f"/api/{resource}/")
                        self.assertEqual(response.status_code,200)
                    print(resource,len(response.content),"bytes",flush=True)
            for resource in ("invoices", "payments"):
                with measure(f"{resource} page {index}", 8):
                    page = api.get(f"/api/{resource}/?page=1")
                    self.assertEqual(page.status_code, 200)
                    self.assertEqual(page.json()["count"], 5280)
                    self.assertEqual(len(page.json()["results"]), 40)
                    print(resource, "page bytes", len(page.content), flush=True)
                url = f"/api/{resource}/?player="
                self.assertEqual(len(api.get(url+str(players[0].pk)).json()), 12)
                self.assertEqual(api.get(url+str(other[4][0].pk)).json(), [])
            self.assertEqual(api.get("/api/tuition-report/",{"club":other[0].pk}).status_code,404)
            foreign = other[4][0].invoices.first()
            self.assertEqual(api.post("/api/payments/",dict(invoice=foreign.pk,amount=1,
                paid_on=timezone.localdate()),format="json").status_code,400)
            self.assertEqual(api.post(f"/api/payments/{foreign.payments.first().pk}/reverse/",
                                       {"reason":"foreign"},format="json").status_code,404)
            self.assertEqual(api.post(f"/api/billing/{foreign.rule_id}/stop/").status_code,404)
            session = TrainingSession.objects.filter(team__branch__club=other[0]).first()
            self.assertEqual(api.get(f"/api/training-sessions/{session.pk}/attendance/").status_code,404)
            api.credentials(HTTP_X_CLUB=str(other[0].pk))
            self.assertEqual(api.get("/api/players/").status_code,403)
            api.credentials(HTTP_X_CLUB=str(club.pk))
            api.force_authenticate(family)
            self.assertEqual(api.get(f"/api/family/players/{other[4][0].pk}/").status_code,404)
            self.assertEqual(api.get(f"/api/family/players/{players[2].pk}/").status_code,404)
            self.assertEqual(api.get("/api/tuition-report/?export=xlsx").status_code,403)
            with measure(f"family {index}"):
                child = api.get(f"/api/family/players/{players[0].pk}/").json()
                self.assertEqual(len(child["history"]),96)
                self.assertEqual(child["balance"],12*(1000000+index*10000)*9//20)
            api.force_authenticate(coach)
            self.assertEqual(len(api.get("/api/players/").json()),55)
            self.assertEqual(len(api.get("/api/training-sessions/").json()),48)
            self.assertEqual(api.get("/api/invoices/").status_code,403)
            session = TrainingSession.objects.filter(team__branch__club=club,team__name="تیم 0").first()
            url = f"/api/training-sessions/{session.pk}/attendance/"
            roster = api.get(url).json()["players"]
            self.assertEqual(len(roster),55)
            with measure("attendance update", 24):
                result = api.post(url, {"entries":[{"player":r["player"],"status":r["status"]} for r in roster]},format="json")
                self.assertEqual(result.status_code,200)
            self.assertEqual(api.post(url, {"entries":[{"player":other[4][0].pk,"status":"present"}]},
                                      format="json").status_code,400)
        if os.getenv("SCALE_BROWSER"):
            from .progress import create_report
            player = clubs[0][4][0]
            team = player.memberships.get(kind="primary").team
            sessions = list(TrainingSession.objects.filter(team=team).order_by("starts_at")[7::8])
            for i, session in enumerate(sessions):
                PlayerEvaluation.objects.create(session=session, player=player, technical=[2,3,3,4,4,5][i],
                    tactical=[2,2,3,2,3,4][i], physical=[2,3,2,3,4,4][i], teamwork=[3,3,4,4,4,5][i])
                day = timezone.localdate(session.starts_at)
                snapshot = create_report(player=player, team=team, period_start=day, period_end=day)
                snapshot.status = "published"
                snapshot.published_at = timezone.now()
                snapshot.development = dict(juggling=9+i, controls=4+i, sprint20=4.8-i/10)
                snapshot.save()
            draft = create_report(player=player, team=player.memberships.get(kind="primary").team,
                period_start=timezone.localdate(), period_end=timezone.localdate(),
                strengths="تصمیم‌گیری سریع در فضای محدود", next_steps="بازی سه به سه با دو لمس")
            # Five teams with three weekly practices plus a guest invitation within 24 hours.
            today = timezone.localdate()
            saturday = today + timedelta(days=7-(today.weekday()+2)%7)
            for i in range(1,6):
                squad = Team.objects.get(branch__club=player.club, name=f"تیم {i}")
                trainer = squad.training_sessions.first().coach
                if i == 1:
                    TrainingSession.objects.create(team=squad, coach=trainer, title="جلسه مهمان",
                                                   starts_at=timezone.now()+timedelta(hours=2))
                for j,topic in enumerate(["پاس کوتاه","حفظ توپ","بازی کوچک"]):
                    day = saturday + timedelta(days=2*j+(i%2))
                    TrainingSession.objects.create(team=squad, coach=trainer, title=topic,
                        starts_at=timezone.make_aware(datetime.combine(day,time(14+i))))
            reminders()
            User.objects.create_superuser("platform", password=password)
            # Include 100 accounts in the first school's access panel.
            extras = User.objects.bulk_create([User(username=f"member-{i:03d}", password="!") for i in range(97)])
            ClubAccess.objects.bulk_create([ClubAccess(user=u, club=clubs[0][0], role="family") for u in extras])
            subprocess.run(["node","scripts/scale-browser.cjs"], cwd=frontend, check=True,
                env={**os.environ,"SCALE_PASSWORD":password,"SCALE_URL":self.live_server_url})
            draft.refresh_from_db()
            self.assertEqual(draft.development["sprint20"], 4.15)
            self.assertIn(8.35, draft.development.values())
