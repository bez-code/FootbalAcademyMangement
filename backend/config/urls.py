from django.urls import include, path
from rest_framework.routers import DefaultRouter
from academy import views

router = DefaultRouter()
router.register("clubs", views.ClubViewSet)
router.register("branches", views.BranchViewSet)
router.register("seasons", views.SeasonViewSet)
router.register("teams", views.TeamViewSet)
router.register("players", views.PlayerViewSet)
router.register("memberships", views.MembershipViewSet)

urlpatterns = [
    path("api/summary/", views.summary),
    path("api/", include(router.urls)),
]
