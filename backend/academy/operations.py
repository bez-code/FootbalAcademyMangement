from datetime import timedelta
from django.db import transaction, IntegrityError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers as s
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from .access import authorize, scope, is_coach
from .family import child
from .inbox import session_members
from .models import (TrainingSession, PracticeReply, Player, Coach, ClubAccess, DrillBlock,
                     Membership, Team, Attendance, ProgressReport, PlayerEvaluation)


@api_view(["POST"])
@transaction.atomic
def reply(request, player, session):
    authorize(request, "feed-read")
    if not request.access or request.access.role != "family":
        raise PermissionDenied()
    person = child(request, player)
    practice = get_object_or_404(TrainingSession.objects.select_for_update(),
                                 pk=session, team__branch__club_id=request.club_id)
    answer = request.data.get("attending")
    if (type(answer) is not bool or request.data.get("version") != practice.schedule_version
            or practice.starts_at <= timezone.now() or practice.attendance.filter(player=person).exists()
            or player not in session_members(practice, practice.starts_at)):
        raise s.ValidationError("امکان پاسخ نیست. برنامه را تازه کنید.")
    PracticeReply.objects.update_or_create(session=practice, player=person,
        version=practice.schedule_version, defaults={"attending": answer})
    from .models import InboxItem
    InboxItem.objects.filter(player=person,session=practice,retired=False).update(retired=True)
    return Response({"attending": answer})


@api_view(["POST"])
def insurance(request, player):
    authorize(request, "players")
    obj = get_object_or_404(scope(request, Player.objects.all()), pk=player)
    obj.insurance_until = s.DateField().run_validation(request.data.get("until"))
    obj.save(update_fields=["insurance_until"])
    return Response({"until": obj.insurance_until})


@api_view(["POST"])
@transaction.atomic
def sequence(request, session):
    authorize(request, "training-sessions")
    practice = get_object_or_404(scope(request, TrainingSession.objects.select_for_update()), pk=session)
    ids = s.ListField(child=s.IntegerField(), allow_empty=False).run_validation(request.data.get("ids"))
    blocks = DrillBlock.objects.filter(session=practice).in_bulk()
    if len(ids) != len(blocks) or set(ids) != set(blocks):
        raise s.ValidationError()
    for i, pk in enumerate(ids, 1):
        blocks[pk].position = i
    DrillBlock.objects.bulk_update(blocks.values(), ["position"])
    return Response(status=204)


def manager(request):
    authorize(request, "coaches")
    if not request.club_id or (request.access and request.access.role != "manager"):
        raise PermissionDenied()


@api_view(["GET", "POST"])
def coach_card(request, coach):
    manager(request)
    obj = get_object_or_404(Coach, pk=coach, club_id=request.club_id)
    if request.method == "POST":
        link = get_object_or_404(ClubAccess, club_id=request.club_id,
                                 user__username=request.data.get("username"))
        if not is_coach(link):
            raise s.ValidationError()
        obj.account = link
        try:
            with transaction.atomic():
                obj.save(update_fields=["account"])
        except IntegrityError:
            raise s.ValidationError("این حساب به مربی دیگری وصل است.")
    sessions = obj.training_sessions.filter(team__branch__club_id=request.club_id,
                                              starts_at__lt=timezone.now())
    result = dict(sessions=sessions.count(), attended=sessions.filter(coach_status__in=["present","late"]).count())
    if obj.account and obj.account.club_id == request.club_id:
        user = obj.account.user
        reviews = PlayerEvaluation.objects.filter(author=user, session__team__branch__club_id=request.club_id)
        result.update(username=user.username, reviews=reviews.count(), feedback=reviews.exclude(feedback="").count(),
                      reports=ProgressReport.objects.filter(author=user, player__club_id=request.club_id).count())
    return Response(result)


@api_view(["GET"])
def statistics(request):
    manager(request)
    club = request.club_id
    today = timezone.localdate()
    days = s.ChoiceField([7, 30, 90, 365]).run_validation(request.GET.get("days", "30"))
    start = today - timedelta(days=days-1)
    groups = {}

    def group(key, title, kind):
        if key not in groups:
            groups[key] = dict(title=title, kind=kind, players=set(), sessions=0, marked=0,
                               present=0, scores=[], reviewed=set())
        return groups[key]

    total = group("all", "کل باشگاه", "club")
    teams = {}
    for team in Team.objects.filter(branch__club_id=club).select_related("branch").order_by("age_group","name"):
        teams[team.pk] = [total, group(team.age_group, str(team.age_group)+" سال", "age"),
                          group(("team",team.pk), team.name+" · "+team.branch.name, "team")]
    members = Membership.objects.filter(team_id__in=teams, player__club_id=club, start_date__lte=today
        ).filter(Q(end_date=None)|Q(end_date__gte=today))
    for tid, pid in members.values_list("team_id","player_id"):
        for g in teams[tid]:
            g["players"].add(pid)
    sessions = TrainingSession.objects.filter(team_id__in=teams, starts_at__date__gte=start, starts_at__lt=timezone.now())
    for tid in sessions.values_list("team_id",flat=True):
        for g in teams[tid]:
            g["sessions"] += 1
    for tid,status in Attendance.objects.filter(session__in=sessions,player__club_id=club).values_list("session__team_id","status"):
        for g in teams[tid]:
            g["marked"] += 1
            g["present"] += int(status in ("present","late"))
    for tid,pid,*scores in PlayerEvaluation.objects.filter(session__in=sessions,player__club_id=club).values_list(
            "session__team_id","player_id","technical","physical","teamwork","tactical"):
        for g in teams[tid]:
            g["scores"].append(sum(scores)/4)
            g["reviewed"].add(pid)
    for g in groups.values():
        scores = g.pop("scores")
        g.update(players=len(g["players"]), reviewed=len(g["reviewed"]), count=len(scores),
                 average=round(sum(scores)/len(scores),2) if scores else None,
                 attendance=round(100*g["present"]/g["marked"]) if g["marked"] else None)
    return Response(list(groups.values()))


@api_view(["POST"])
@transaction.atomic
def group_review(request, session):
    from .progress import create_evaluation, ProgressError
    authorize(request, "evaluations")
    practice = get_object_or_404(scope(request, TrainingSession.objects.select_for_update()), pk=session)
    ids = s.ListField(child=s.IntegerField(min_value=1), allow_empty=False,
                      max_length=100).run_validation(request.data.get("players"))
    scores = {key:s.IntegerField(min_value=1,max_value=5).run_validation(request.data.get(key))
              for key in ("technical","tactical","physical","teamwork")}
    feedback = s.CharField(max_length=1000,allow_blank=True).run_validation(request.data.get("feedback",""))
    if practice.attendance.filter(player_id__in=ids,status__in=("present","late")).count()!=len(ids):
        raise s.ValidationError()
    from .serializers import PlayerEvaluationSerializer
    try:
        results = [create_evaluation(session=practice,player=p,author=request.user,feedback=feedback,**scores)
                   for p in Player.objects.filter(pk__in=ids,club_id=practice.team.branch.club_id)]
        if len(results)!=len(ids):
            raise s.ValidationError()
    except ProgressError as exc:
        raise s.ValidationError(str(exc)) from exc
    return Response(PlayerEvaluationSerializer(results,many=True).data)


@api_view(["POST"])
@transaction.atomic
def end_membership(request, pk):
    authorize(request, "memberships")
    row = get_object_or_404(scope(request, Membership.objects.select_for_update()), pk=pk)
    day = s.DateField().run_validation(request.data.get("end_date"))
    if day < max(timezone.localdate(), row.start_date) or (row.end_date and row.end_date < timezone.localdate()):
        raise s.ValidationError()
    row.end_date = day
    row.save(update_fields=["end_date"])
    return Response({"end_date": day})
