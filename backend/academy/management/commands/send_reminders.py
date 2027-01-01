from time import sleep

from django.core.management.base import BaseCommand
from django.db import close_old_connections
from academy.inbox import reminders


class Command(BaseCommand):
    help = "Generate internal practice and tuition reminders. Safe to repeat."

    def add_arguments(self, parser):
        parser.add_argument("--hours", type=int, choices=[8,24], default=24)
        parser.add_argument("--watch", action="store_true", help="Repeat every 15 minutes")

    def handle(self, *args, **options):
        while True:
            reminders(options["hours"])
            self.stdout.write("Internal reminder scan completed.")
            if not options["watch"]:
                return
            sleep(900)
            close_old_connections()
