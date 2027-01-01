from django.utils import timezone
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction, IntegrityError
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework.authentication import SessionAuthentication
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from .models import Club, ClubAccess, Player, Team

GROUPS = {
    "members": ["branches", "seasons", "teams", "players", "memberships", "coaches"],
    "training": ["training-sessions", "evaluations", "progress-reports"],
    "finance": ["fee-plans", "invoices", "payments", "expenses"],
    "feed": ["feed-posts"],
    "notify": ["notification-batches"],
}
REFERENCES = {
    "training": GROUPS["members"],
    "finance": ["players", "branches", "coaches", "teams"],
    "feed": ["teams", "branches", "coaches", "training-sessions"],
    "notify": ["teams", "branches"],
}
LOOKUP = {"club": "pk", "team": "branch__club_id", "membership": "player__club_id",
          "invoice": "player__club_id", "payment": "invoice__player__club_id",
          "trainingsession": "team__branch__club_id", "playerevaluation": "player__club_id",
          "progressreport": "player__club_id"}


def scope(request, qs):
    if request.club_id is None:
        return qs
    model = qs.model._meta.model_name
    qs = qs.filter(**{LOOKUP.get(model, "club_id"): request.club_id})
    if not is_coach(request.access):
        return qs
    teams = request.access.teams.filter(branch__club_id=request.club_id)
    if model == "branch":
        return qs.filter(pk__in=teams.values("branch_id"))
    if model == "season":
        return qs.filter(pk__in=teams.values("season_id"))
    if model == "team":
        return qs.filter(pk__in=teams)
    if model == "player":
        return qs.filter(memberships__team__in=teams).distinct()
    if model in ("membership", "trainingsession", "progressreport"):
        return qs.filter(team__in=teams)
    if model == "playerevaluation":
        return qs.filter(session__team__in=teams)
    if model in ("feedpost", "notificationbatch"):
        # A shared post or batch exposes all its recipients, so require every team.
        links = qs.model.teams.through.objects.exclude(team__in=teams)
        return qs.filter(teams__in=teams).exclude(pk__in=links.values(model + "_id")).distinct()
    if model in ("club", "coach"):
        return qs
    return qs.none()


def is_coach(access):
    return access and access.role == "staff" and "training" in access.features


def authorize(request, resource):
    raw = request.headers.get("X-Club", "")
    if raw and (not raw.isascii() or not raw.isdigit() or len(raw) > 18 or int(raw) < 1):
        raise PermissionDenied()
    request.club_id = int(raw) if raw else None
    request.access = None
    if request.user.is_superuser:
        if resource == "family":
            raise PermissionDenied()
        return
    access = ClubAccess.objects.filter(user=request.user, club_id=request.club_id).first()
    if resource == "family" and (not access or access.role != "family"):
        raise PermissionDenied()
    if access and access.club.trial_until and access.club.trial_until <= timezone.now():
        raise PermissionDenied("دوره آزمایشی مدرسه پایان یافته است. برای فعال‌سازی با پشتیبانی تماس بگیرید.")
    if not access or (resource == "clubs" and request.method == "POST"):
        raise PermissionDenied()
    request.access = access
    read = request.method in ("GET", "HEAD")
    if access.role == "manager" or (read and resource == "clubs"):
        return
    if access.role == "family":
        if (read and resource in ("players", "family")) or resource in ("feed-read", "inbox"):
            return
        raise PermissionDenied()
    for key in access.features:
        if is_coach(access) and key not in ("training", "feed", "notify"):
            continue
        if resource in GROUPS[key] or (read and resource in REFERENCES.get(key, [])):
            return
    raise PermissionDenied()


def profile(user):
    if not user.is_authenticated:
        return {"username": None}
    if user.is_superuser:
        rows = [(c, "manager", []) for c in Club.objects.all()]
    else:
        rows = [(a.club, a.role, a.features) for a in
                ClubAccess.objects.filter(user=user).select_related("club")]
    clubs = []
    for club, role, features in rows:
        if not user.is_superuser and club.trial_until and club.trial_until <= timezone.now():
            continue
        keys = list(GROUPS) if role == "manager" else features
        if role == "staff" and "training" in keys:
            keys = [k for k in keys if k in ("training", "feed", "notify")]
        write = [item for k in keys for item in GROUPS[k]]
        read = set(write + ["clubs"] + [item for k in keys for item in REFERENCES.get(k, [])])
        if role == "family":
            read.add("players")
        clubs.append(dict(id=club.pk, name=club.name, role=role, read=sorted(read), write=write))
    return dict(username=user.username, can_link=user.has_usable_password() and not hasattr(user, "mobileidentity"), platform=user.is_superuser, clubs=clubs)


@ensure_csrf_cookie
@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def session(request):
    SessionAuthentication().enforce_csrf(request)
    if request.method == "POST":
        if request.data.get("logout") is True:
            logout(request)
        else:
            user = authenticate(request, username=request.data.get("username"), password=request.data.get("password"))
            if not user:
                return Response({"detail": "نام کاربری یا رمز صحیح نیست."}, status=400)
            login(request, user)
    return Response(profile(request.user))


class AccessInput(serializers.Serializer):
    username = serializers.RegexField(r"^[a-zA-Z0-9._@+-]{3,100}$")
    password = serializers.CharField(required=False, min_length=12, trim_whitespace=False)
    role = serializers.ChoiceField(choices=["manager", "staff", "family", "remove"])
    features = serializers.ListField(child=serializers.ChoiceField(choices=list(GROUPS)), default=list)
    teams = serializers.ListField(child=serializers.IntegerField(min_value=1), default=list)
    children = serializers.ListField(child=serializers.IntegerField(min_value=1), default=list)


@api_view(["GET", "POST"])
def accounts(request):
    authorize(request, "accounts")
    if not request.club_id:
        raise PermissionDenied()
    rows = ClubAccess.objects.filter(club_id=request.club_id)
    if request.method == "POST":
        form = AccessInput(data=request.data)
        form.is_valid(raise_exception=True)
        d = form.validated_data
        role = d["role"]
        teams = set()
        if role == "staff" and "training" in d["features"]:
            if set(d["features"]) - {"training", "feed", "notify"}:
                raise serializers.ValidationError("برای مربی فقط تمرین، فید و اطلاع‌رسانی مجاز است.")
            teams = set(d["teams"])
            if not teams or Team.objects.filter(branch__club_id=request.club_id, pk__in=teams).count() != len(teams):
                raise serializers.ValidationError("حداقل یک تیم از همین باشگاه انتخاب کنید.")
        children = set(d["children"]) if role == "family" else set()
        try:
            with transaction.atomic():
                club = Club.objects.select_for_update().get(pk=request.club_id)
                authorize(request, "accounts")
                if role == "family" and (not children or Player.objects.filter(
                        club=club, pk__in=children).count() != len(children)):
                    raise serializers.ValidationError("فرزند همین باشگاه را انتخاب کنید.")
                user = User.objects.filter(username=d["username"]).first()
                if user and (user == request.user or user.is_superuser):
                    raise PermissionDenied()
                if role == "remove":
                    rows.filter(user=user).delete()
                else:
                    if not user:
                        if not d.get("password"):
                            raise serializers.ValidationError("برای حساب جدید رمز تعیین کنید.")
                        validate_password(d["password"])
                        user = User.objects.create_user(d["username"], password=d["password"])
                    elif "password" in d:
                        raise serializers.ValidationError("برای حساب موجود رمز را خالی بگذارید.")
                    row, _ = rows.update_or_create(club=club, user=user, defaults={
                        "role": role, "features": d["features"] if role == "staff" else []})
                    row.children.set(children)
                    row.teams.set(teams)
        except ValidationError:
            raise serializers.ValidationError("رمز ساده یا رایج است. رمز طولانی‌تر و ترکیبی انتخاب کنید.")
        except (IntegrityError, Club.DoesNotExist):
            raise serializers.ValidationError("حساب ذخیره نشد. فهرست کاربران را تازه کنید و دوباره تلاش کنید.")
    return Response([dict(username=a.user.username, role=a.role, features=a.features,
                          teams=[t.pk for t in a.teams.all()], children=[p.pk for p in a.children.all()])
                     for a in rows.select_related("user").prefetch_related("children", "teams")])
