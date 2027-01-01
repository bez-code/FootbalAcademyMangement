from academy import workspace, operations
from academy import drills
from academy.family import child_dashboard, mark_read
from academy import mobile, inbox, billing_api
from academy import access, skills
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
router.register("expenses", views.ClubExpenseViewSet, basename="expense")
router.register("notification-batches", views.NotificationBatchViewSet, basename="notification-batch")
router.register("coaches", views.CoachViewSet, basename="coach")
router.register("training-sessions", views.TrainingSessionViewSet, basename="training-session")
router.register("evaluations", views.PlayerEvaluationViewSet, basename="evaluation")
router.register("progress-reports", views.ProgressReportViewSet, basename="progress-report")
router.register("feed-posts", views.FeedPostViewSet, basename="feed-post")

urlpatterns = [
    path("api/membership-end/<int:pk>/", operations.end_membership),
    path("api/group-review/<int:session>/", operations.group_review),
    path("api/family/<int:player>/reply/<int:session>/", operations.reply),
    path("api/insurance/<int:player>/", operations.insurance),
    path("api/sequence/<int:session>/", operations.sequence),
    path("api/stats/", operations.statistics),
    path("api/coach-card/<int:coach>/", operations.coach_card),
    path("api/collections/", workspace.collections),
    path("api/drafts/<str:kind>/<int:target>/", workspace.draft),
    path("api/drills/", drills.library),
    path("api/plan/<int:session_id>/visibility/", drills.visibility),
    path("api/plan/", drills.plan),
    path("api/plan/<int:pk>/", drills.plan),
    path("api/family/players/<int:player_id>/plan/", drills.plan),
    path("api/skill-tests/", skills.definitions),
    path("api/players/<int:player_id>/profile/", skills.profile),
    path("api/family/players/<int:player_id>/profile/", skills.profile, {"family": True}),
    path("api/billing/", billing_api.rules),
    path("api/billing/<int:pk>/issue/", billing_api.run_rule, {"operation": "issue"}),
    path("api/billing/<int:pk>/stop/", billing_api.run_rule, {"operation": "stop"}),
    path("api/payments/<int:pk>/reverse/", billing_api.adjust),
    path("api/tuition-report/", billing_api.report),
    path("api/inbox/", inbox.inbox),
    path("api/inbox/<int:pk>/read/", inbox.read),
    path("api/family/players/<int:player_id>/feed/<int:post_id>/read/", mark_read),
    path("api/family/players/<int:player_id>/", child_dashboard),
    path("api/mobile/request/", mobile.request_code),
    path("api/mobile/verify/", mobile.verify_code),
    path("api/session/", access.session),
    path("api/accounts/", access.accounts),
    path("api/summary/", views.summary),
    path("api/finance-summary/", views.finance_summary),
    path("api/family-reports/", views.family_reports),
    path("api/team-feed/", views.team_feed),
    path("api/", include(router.urls)),
]
