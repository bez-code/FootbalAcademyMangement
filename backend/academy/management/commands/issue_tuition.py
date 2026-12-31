from time import sleep

from django.core.management.base import BaseCommand
from django.db import close_old_connections
from django.utils import timezone
from academy.billing import issue
from academy.models import BillingRule


class Command(BaseCommand):
    help = "Issue configured tuition invoices once or hourly"

    def add_arguments(self, parser):
        parser.add_argument("--watch", action="store_true")

    def handle(self, *args, **options):
        while True:
            rules = BillingRule.objects.filter(active=True, start__lte=timezone.localdate())
            count = sum(issue(pk) for pk in rules.values_list("pk", flat=True).order_by("pk"))
            self.stdout.write(f"Issued {count} invoices")
            if not options["watch"]:
                return
            sleep(3600)
            close_old_connections()
