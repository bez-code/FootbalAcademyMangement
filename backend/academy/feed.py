"""Educational feed publication rules."""
from django.db import transaction
from django.utils import timezone
from django.db.models import F, OuterRef, Q, Subquery
from .models import FeedPost, FeedRead, Membership, Player


class FeedError(ValueError):
    pass


@transaction.atomic
def create_post(*, teams, **fields):
    club = fields["club"]
    if not teams:
        raise FeedError("حداقل یک تیم انتخاب کنید.")
    if fields["coach"].club_id != club.id or any(t.branch.club_id != club.id for t in teams):
        raise FeedError("مربی و تیم‌ها باید متعلق به همان باشگاه باشند.")
    session = fields.get("session")
    if session and session.team_id not in {t.id for t in teams}:
        raise FeedError("جلسه باید متعلق به یکی از تیم‌های انتخابی باشد.")
    if not fields.get("body", "").strip() and not fields.get("media_url", "").strip():
        raise FeedError("متن یا پیوند محتوای آموزشی را وارد کنید.")
    post = FeedPost.objects.create(**fields)
    post.teams.set(teams)
    return post


@transaction.atomic
def publish_post(post_id):
    post = FeedPost.objects.select_for_update().get(pk=post_id)
    if post.status == FeedPost.Status.DRAFT:
        post.status = FeedPost.Status.PUBLISHED
        post.published_at = timezone.now()
        post.save(update_fields=["status", "published_at"])
        from .inbox import deliver
        members = active_memberships(post.club_id).filter(team__in=post.teams.all())
        deliver(post.club_id, members.values("player_id"), f"post:{post.pk}",
                "اطلاعیه جدید" if post.kind == "notice" else "مطلب آموزشی جدید", post.title, post=post)
    return post


def active_memberships(club_id):
    today = timezone.localdate()
    return Membership.objects.filter(
        Q(end_date__isnull=True) | Q(end_date__gte=today),
        player__club_id=club_id, team__branch__club_id=club_id, start_date__lte=today,
    )


def visible_posts(player):
    teams = active_memberships(player.club_id).filter(player=player).values("team_id")
    return FeedPost.objects.filter(
        club_id=player.club_id, status=FeedPost.Status.PUBLISHED, teams__in=teams,
    ).distinct().order_by("-published_at", "-id")


def family_feed(player, user):
    receipt = FeedRead.objects.filter(post_id=OuterRef("pk"), player=player, user=user)
    return list(visible_posts(player).annotate(
        coach_name=F("coach__name"), read_at=Subquery(receipt.values("read_at")[:1]),
    ).values("id", "kind", "title", "body", "media_url", "coach_name", "published_at", "read_at"))


def readership(post):
    members = active_memberships(post.club_id).filter(team__in=post.teams.all())
    receipts = post.receipts.filter(player_id=OuterRef("pk")).order_by("read_at")
    return list(Player.objects.filter(pk__in=members.values("player_id")).annotate(
        read_at=Subquery(receipts.values("read_at")[:1]),
    ).order_by("full_name", "id").values("id", "full_name", "read_at"))
