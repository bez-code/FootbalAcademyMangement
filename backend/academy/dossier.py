import json
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, APIException
from rest_framework.response import Response
from .models import Player


class PrivateFields(serializers.ModelSerializer):
    address = serializers.CharField(max_length=400, allow_blank=True)
    national_id = serializers.RegexField(r"^[0-9]{10}$", allow_blank=True)
    height = serializers.IntegerField(min_value=1, max_value=300, allow_null=True)
    weight = serializers.DecimalField(max_digits=5, decimal_places=1, min_value=0, allow_null=True)
    second_phone = serializers.RegexField(r"^\+?[0-9]{7,15}$", allow_blank=True)

    class Meta:
        model = Player
        fields = ["full_name", "birth_date", "guardian_name", "guardian_phone", "guardian_email",
                  "address", "national_id", "height", "weight", "second_phone"]

    def validate_birth_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("تاریخ تولد نباید در آینده باشد.")
        return value


def dossier(request, player):
    if not request.club_id or (request.access and request.access.role != "manager" and
                                "members" not in request.access.features):
        raise PermissionDenied()
    if not settings.PLAYER_KEY:
        raise APIException("کلید پرونده تنظیم نشده است. با پشتیبانی تماس بگیرید.")
    try:
        cipher = Fernet(settings.PLAYER_KEY)
        extra = dict(address="", national_id="", height=None, weight=None, second_phone="")
        identity = [player.club_id, player.pk]
        if player.private_record:
            owner, extra = json.loads(cipher.decrypt(player.private_record.encode()))
            if owner != identity:
                raise InvalidToken()
    except (ValueError, InvalidToken):
        raise APIException("پرونده باز نشد. کلید پرونده را با پشتیبانی بررسی کنید.")
    public = ["full_name", "birth_date", "guardian_name", "guardian_phone", "guardian_email"]
    if request.method == "POST":
        form = PrivateFields(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        if data.get("national_id") or request.data.get("erase_id") is True:
            extra["national_id"] = data.get("national_id", "")
        for field in ("address", "height", "weight", "second_phone"):
            extra[field] = data[field]
        for field in public:
            if field in data:
                setattr(player, field, data[field])
        player.private_record = cipher.encrypt(json.dumps([identity, extra], default=str).encode()).decode()
        player.save(update_fields=public + ["private_record"])
    suffix = extra.pop("national_id")[-4:]
    response = Response(dict(**{key:getattr(player,key) for key in public}, **extra, suffix=suffix))
    response["Cache-Control"] = "private, no-store"
    return response
