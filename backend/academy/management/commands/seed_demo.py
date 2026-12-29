from datetime import date, datetime
from zoneinfo import ZoneInfo
from django.core.management.base import BaseCommand
from django.db import transaction
from academy.models import Club, Branch, Season, Team, Player, Membership, FeePlan, Invoice, Payment, Coach, TrainingSession, PlayerEvaluation, ProgressReport, FeedPost, ClubExpense
from academy.finance import create_invoice, record_payment, record_expense
from academy.training import record_attendance
from academy.progress import create_evaluation, create_report, publish_report
from academy.feed import create_post, publish_post


class Command(BaseCommand):
    help = "Create fictional academy records for local learning."

    @transaction.atomic
    def handle(self, *args, **options):
        club, _ = Club.objects.get_or_create(name="آکادمی سپهر")
        season, _ = Season.objects.get_or_create(
            club=club, name="فصل ۱۴۰۵",
            defaults={"start_date": date(2026, 3, 21), "end_date": date(2027, 3, 20)})
        north, _ = Branch.objects.get_or_create(club=club, name="شعبه شمال")
        south, _ = Branch.objects.get_or_create(club=club, name="شعبه جنوب")
        teams = []
        for branch, name, age in [(north, "سپهر زیر ۱۲، تیم اول", 12),
                                  (north, "سپهر زیر ۱۲، تیم دوم", 12),
                                  (south, "سپهر زیر ۱۴", 14),
                                  (south, "سپهر زیر ۱۶", 16)]:
            team, _ = Team.objects.get_or_create(branch=branch, season=season, name=name,
                                                  defaults={"age_group": age})
            teams.append(team)
        names = ["آرمان مهر", "سام نیک‌پی", "پارسا روشن", "کیان بهار", "علی راد",
                 "نیما فرهمند", "ماهان نوری", "امیر شایان", "سینا آذر", "بردیا مهران",
                 "رایان نیک‌نام", "طاها بهشتی"]
        for i, name in enumerate(names):
            team = teams[i % len(teams)]
            player, _ = Player.objects.get_or_create(
                club=club, full_name=name,
                defaults={"birth_date": date(2011 + i % 4, 5, 12), "guardian_name": "ولی آزمایشی"})
            Membership.objects.get_or_create(player=player, team=team,
                defaults={"start_date": date(2026, 4, 1), "kind": "primary"})
        player = Player.objects.get(club=club, full_name=names[0])
        Membership.objects.get_or_create(player=player, team=teams[1],
            defaults={"start_date": date(2026, 4, 1), "kind": "guest"})
        plan, _ = FeePlan.objects.get_or_create(club=club, name="شهریه ماهانه نمونه",
            defaults={"kind": "monthly", "unit_amount": 1500000})
        for i, name in enumerate(names[:4]):
            p = Player.objects.get(club=club, full_name=name)
            if not Invoice.objects.filter(player=p, plan=plan, period_start=date(2026, 4, 1)).exists():
                invoice = create_invoice(player=p, plan=plan, period_start=date(2026, 4, 1),
                    period_end=date(2026, 4, 30), discount=300000 if i == 0 else 0)
                record_payment(invoice_id=invoice.id, amount=800000 if i == 0 else 1500000,
                    paid_on=date(2026, 4, 2), reference="رسید نمونه")
        coach, _ = Coach.objects.get_or_create(club=club, name="مربی آزمایشی سپهر")
        session, created = TrainingSession.objects.get_or_create(
            team=teams[0], title="تمرین پاس و کنترل",
            starts_at=datetime(2026, 4, 10, 16, 0, tzinfo=ZoneInfo("Asia/Tehran")),
            defaults={"coach": coach, "duration_minutes": 60, "training_plan": "گرم کردن، پاس دونفره و بازی کوتاه"})
        if created:
            first = Player.objects.get(club=club, full_name=names[0])
            record_attendance(session_id=session.id, entries=[{"player": first.id, "status": "present"}],
                              coach_status="present")
        for i, name in enumerate([names[0], names[4]]):
            p = Player.objects.get(club=club, full_name=name)
            if not PlayerEvaluation.objects.filter(session=session, player=p).exists():
                create_evaluation(session=session, player=p, technical=4, tactical=3, physical=4,
                                  teamwork=5, feedback="پاس‌های دقیق‌تر و همکاری خوب")
            if not ProgressReport.objects.filter(player=p, period_start=date(2026, 4, 1),
                                                 period_end=date(2026, 4, 30)).exists():
                report = create_report(player=p, period_start=date(2026, 4, 1), period_end=date(2026, 4, 30),
                    strengths="همکاری و کنترل توپ" if i == 0 else "",
                    next_steps="تمرین پاس با پای غیرتخصصی" if i == 0 else "")
                if i == 0:
                    publish_report(report.id)
        if not FeedPost.objects.filter(club=club, title="تمرین پاس دونفره").exists():
            post = create_post(club=club, coach=coach, teams=teams[:2], session=session,
                title="تمرین پاس دونفره", body="در خانه حرکت دریافت توپ و پاس را مرور کنید.")
            publish_post(post.id)
        if not FeedPost.objects.filter(club=club, title="مرور کنترل توپ").exists():
            create_post(club=club, coach=coach, teams=[teams[2]], title="مرور کنترل توپ",
                body="نکات تمرین جلسه بعد را مرور کنید.")
        if not ClubExpense.objects.filter(club=club, title="خرید توپ تمرینی نمونه").exists():
            record_expense(club=club, branch=north, title="خرید توپ تمرینی نمونه",
                category="تجهیزات", amount=450000, paid_on=date(2026, 4, 5))
        self.stdout.write("Fictional demo data is ready.")
