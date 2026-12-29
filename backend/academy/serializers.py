from rest_framework import serializers
from .models import Club, Branch, Season, Team, Player, Membership


class ClubSerializer(serializers.ModelSerializer):
    class Meta:
        model = Club
        fields = ["id", "name"]


class BranchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = ["id", "club", "name"]


class SeasonSerializer(serializers.ModelSerializer):
    class Meta:
        model = Season
        fields = ["id", "club", "name", "start_date", "end_date"]

    def validate(self, attrs):
        if attrs["end_date"] < attrs["start_date"]:
            raise serializers.ValidationError("پایان فصل باید پس از شروع آن باشد.")
        return attrs


class TeamSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    season_name = serializers.CharField(source="season.name", read_only=True)

    class Meta:
        model = Team
        fields = ["id", "branch", "season", "name", "age_group", "branch_name", "season_name"]

    def validate(self, attrs):
        if attrs["branch"].club_id != attrs["season"].club_id:
            raise serializers.ValidationError("شعبه و فصل باید متعلق به یک باشگاه باشند.")
        return attrs


class PlayerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Player
        fields = ["id", "club", "full_name", "birth_date", "guardian_name", "guardian_phone"]


class MembershipSerializer(serializers.ModelSerializer):
    player_name = serializers.CharField(source="player.full_name", read_only=True)
    team_name = serializers.CharField(source="team.name", read_only=True)

    class Meta:
        model = Membership
        fields = ["id", "player", "team", "start_date", "end_date", "kind", "player_name", "team_name"]
        validators = []

    def validate(self, attrs):
        if attrs["player"].club_id != attrs["team"].branch.club_id:
            raise serializers.ValidationError("بازیکن و تیم باید متعلق به یک باشگاه باشند.")
        if attrs.get("end_date") and attrs["end_date"] < attrs["start_date"]:
            raise serializers.ValidationError("پایان عضویت پیش از شروع آن است.")
        if Membership.objects.filter(player=attrs["player"], team=attrs["team"]).exists():
            raise serializers.ValidationError("این عضویت قبلاً ثبت شده است.")
        return attrs
