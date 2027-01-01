from datetime import timedelta
from django.core.management.base import BaseCommand, CommandError
from django.contrib.auth.models import User
from django.db import transaction
from django.utils import timezone
from academy.models import Club, ClubAccess


class Command(BaseCommand):
    help = "Create a school for an existing verified user or activate a trial in place."

    def add_arguments(self, parser):
        parser.add_argument("--activate", type=int)
        parser.add_argument("--name")
        parser.add_argument("--manager")
        parser.add_argument("--days", choices=[7, 30], type=int)

    @transaction.atomic
    def handle(self, *args, **opts):
        if opts["activate"] and not any(opts[k] for k in ("name","manager","days")):
            if not Club.objects.filter(pk=opts["activate"], trial_until__isnull=False).update(trial_until=None):
                raise CommandError("Trial not found")
            return
        if opts["activate"] or not opts["days"] or not (opts["name"] or "").strip():
            raise CommandError("Use --name --manager --days or --activate ID")
        manager = User.objects.filter(username=opts["manager"], is_superuser=False, is_active=True).first()
        if not manager:
            raise CommandError("Check manager account")
        club = Club.objects.create(name=opts["name"].strip(), trial_until=timezone.now()+timedelta(days=opts["days"]))
        ClubAccess.objects.create(club=club,user=manager,role="manager")
        self.stdout.write(str(club.pk))
