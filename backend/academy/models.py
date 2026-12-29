from django.db import models


class Club(models.Model):
    name = models.CharField(max_length=150)

    def __str__(self):
        return self.name


class Branch(models.Model):
    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="branches")
    name = models.CharField(max_length=150)

    def __str__(self):
        return self.name


class Season(models.Model):
    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="seasons")
    name = models.CharField(max_length=80)
    start_date = models.DateField()
    end_date = models.DateField()

    def __str__(self):
        return self.name


class Team(models.Model):
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name="teams")
    season = models.ForeignKey(Season, on_delete=models.PROTECT, related_name="teams")
    name = models.CharField(max_length=150)
    age_group = models.PositiveSmallIntegerField()

    def __str__(self):
        return self.name


class Player(models.Model):
    club = models.ForeignKey(Club, on_delete=models.PROTECT, related_name="players")
    full_name = models.CharField(max_length=150)
    birth_date = models.DateField()
    guardian_name = models.CharField(max_length=150, blank=True)
    guardian_phone = models.CharField(max_length=15, blank=True)

    def __str__(self):
        return self.full_name


class Membership(models.Model):
    player = models.ForeignKey(Player, on_delete=models.PROTECT, related_name="memberships")
    team = models.ForeignKey(Team, on_delete=models.PROTECT, related_name="memberships")
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    kind = models.CharField(max_length=12, choices=[("primary", "Primary"), ("guest", "Guest")], default="primary")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["player", "team"], name="unique_player_team_membership")
        ]
