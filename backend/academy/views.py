from rest_framework import mixins, viewsets
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import Club, Branch, Season, Team, Player, Membership
from .serializers import (ClubSerializer, BranchSerializer, SeasonSerializer,
                          TeamSerializer, PlayerSerializer, MembershipSerializer)


class ListCreateViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    pass


class ClubViewSet(ListCreateViewSet):
    queryset = Club.objects.order_by("id")
    serializer_class = ClubSerializer


class BranchViewSet(ListCreateViewSet):
    queryset = Branch.objects.order_by("id")
    serializer_class = BranchSerializer


class SeasonViewSet(ListCreateViewSet):
    queryset = Season.objects.order_by("id")
    serializer_class = SeasonSerializer


class TeamViewSet(ListCreateViewSet):
    queryset = Team.objects.select_related("branch", "season").order_by("id")
    serializer_class = TeamSerializer


class PlayerViewSet(ListCreateViewSet):
    queryset = Player.objects.order_by("id")
    serializer_class = PlayerSerializer


class MembershipViewSet(ListCreateViewSet):
    queryset = Membership.objects.select_related("player", "team").order_by("id")
    serializer_class = MembershipSerializer


@api_view(["GET"])
def summary(request):
    return Response({
        "clubs": Club.objects.count(),
        "branches": Branch.objects.count(),
        "teams": Team.objects.count(),
        "players": Player.objects.count(),
        "memberships": Membership.objects.count(),
    })
