"""Educational feed publication rules."""
from django.db import transaction
from django.utils import timezone
from .models import FeedPost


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
    return post
