"""Run the browser simulation with a fresh file-backed test DB and real cookie sessions."""
import os
import tempfile
from pathlib import Path

import django
from django.conf import settings
from django.core.management import call_command

if __name__ == "__main__":
    os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
    os.environ["SCALE_BROWSER"] = "1"
    with tempfile.TemporaryDirectory() as folder:
        settings.DATABASES = {"default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": ":memory:",
            "TEST": {"NAME": str(Path(folder) / "scale.sqlite3")},
        }}
        from cryptography.fernet import Fernet
        settings.PLAYER_KEY = Fernet.generate_key()
        django.setup()
        call_command("test", "academy.test_scale")
