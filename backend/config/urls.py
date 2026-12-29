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
router.register("fee-plans", views.FeePlanViewSet, basename="fee-plan")
router.register("invoices", views.InvoiceViewSet, basename="invoice")
router.register("payments", views.PaymentViewSet, basename="payment")
router.register("coaches", views.CoachViewSet, basename="coach")
router.register("training-sessions", views.TrainingSessionViewSet, basename="training-session")

urlpatterns = [
    path("api/summary/", views.summary),
    path("api/finance-summary/", views.finance_summary),
    path("api/", include(router.urls)),
]
