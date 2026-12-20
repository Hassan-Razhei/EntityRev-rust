use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{MorphType, create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid, invalid};
use serde::Serialize;

use crate::http::handlers::options::{entity_options, status_options};
use crate::models::{Comment, CommentPolicy, CommentStatus, InteractionEntity, User};

#[laravel::query]
#[derive(Serialize)]
pub struct CommentFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
    pub status: Option<CommentStatus>,
}

pub async fn index(Query(filters): Query<CommentFilters>) -> laravel::Result<Page> {
    let mut query = Comment::query()
        .filter(Comment::is_visible())
        .with((Comment::user, Comment::entity));

    if !filters.q.is_empty() {
        query = query.filter(Comment::content.contains(&filters.q));
    }

    if let Some(status) = filters.status {
        query = query.filter(Comment::status.eq(status));
    }

    let comments = query
        .order_by(Comment::created_at.desc())
        .order_by(Comment::id.desc())
        .paginate(10)
        .await?;

    Ok(inertia::render("Comments/Index", props! { comments, filters }))
}

pub async fn create(_user: Authenticated<User>) -> laravel::Result<Page> {
    Ok(inertia::render(
        "Comments/Create",
        props! {
            statuses => status_options(CommentStatus::ALL, CommentStatus::label),
            entities => entity_options().await?,
            comments => comment_options().await?,
        },
    ))
}

/// A visible comment that a new comment may reply to.
#[derive(Serialize)]
pub struct CommentOption {
    pub id: Uuid,
    pub entity_type: String,
    pub entity_id: Uuid,
    pub label: String,
}

async fn comment_options() -> laravel::Result<Vec<CommentOption>> {
    let comments = Comment::query()
        .filter(Comment::is_visible())
        .with(Comment::user)
        .order_by(Comment::created_at.desc())
        .order_by(Comment::id.desc())
        .get()
        .await?;

    Ok(comments
        .into_iter()
        .map(|comment| {
            let excerpt: String = comment.content.chars().take(80).collect();
            let suffix = if comment.content.chars().count() > 80 {
                "…"
            } else {
                ""
            };

            CommentOption {
                id: comment.id,
                entity_type: comment.entity_type.name().to_owned(),
                entity_id: comment.entity_id,
                label: format!("{}: {}{}", comment.user.name, excerpt, suffix),
            }
        })
        .collect())
}

#[laravel::input(fills = Comment)]
#[validate(authenticated)]
pub struct NewComment {
    #[validate(required)]
    pub content: String,
    #[fill(skip)]
    #[validate(required, max_length(50))]
    pub entity_type: String,
    pub entity_id: Uuid,
    #[validate(exists(Comment::id))]
    pub parent_id: Option<Uuid>,
    #[validate(max_length(100))]
    pub anchor_id: Option<String>,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewComment>,
) -> laravel::Result<Redirect> {
    let Some(entity_type) = MorphType::<InteractionEntity>::parse(&input.entity_type) else {
        invalid!(entity_type => "نوع الكيان غير معروف.");
    };

    if !InteractionEntity::exists(entity_type, input.entity_id).await? {
        invalid!(entity_id => "الكيان المحدد غير موجود.");
    }

    if let Some(parent_id) = input.parent_id
        && !is_parent_target(parent_id, entity_type, input.entity_id).await?
    {
        invalid!(parent_id => "التعليق الأب غير موجود أو لا ينتمي إلى الكيان نفسه.");
    }

    let comment = create!(Comment {
        user: &user,
        entity_type,
        ..input
    })
    .await?;

    Ok(redirect!(show, &comment).with("status", "تم إضافة التعليق بنجاح"))
}

pub async fn show(mut comment: Comment) -> laravel::Result<Page> {
    ensure_visible(&comment)?;
    comment
        .load((
            Comment::user,
            Comment::entity,
            Comment::parent.query(|parent| parent.filter(Comment::is_visible())),
            Comment::replies.query(|replies| replies.filter(Comment::is_visible())),
        ))
        .await?;

    Ok(inertia::render("Comments/Show", props! { comment }))
}

pub async fn edit(user: Authenticated<User>, comment: Comment) -> laravel::Result<Page> {
    ensure_visible(&comment)?;
    user.authorize(CommentPolicy::update, &comment).await?;

    Ok(inertia::render(
        "Comments/Edit",
        props! {
            comment,
            statuses => status_options(CommentStatus::ALL, CommentStatus::label),
        },
    ))
}

#[laravel::input(fills = Comment)]
#[validate(authorize(CommentPolicy::update, route("comment")))]
pub struct UpdateComment {
    #[validate(required)]
    pub content: String,
    pub status: Sometimes<CommentStatus>,
    pub is_internal: Sometimes<bool>,
}

pub async fn update(mut comment: Comment, Valid(input): Valid<UpdateComment>) -> laravel::Result<Redirect> {
    ensure_visible(&comment)?;

    update!(comment { ..input }).await?;

    Ok(redirect!(show, &comment).with("status", "تم تحديث التعليق بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut comment: Comment) -> laravel::Result<Redirect> {
    ensure_visible(&comment)?;
    user.authorize(CommentPolicy::delete, &comment).await?;

    update!(comment {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف التعليق بنجاح"))
}

fn ensure_visible(comment: &Comment) -> laravel::Result<()> {
    if comment.deleted_at.is_some() {
        laravel::abort!(404, "التعليق غير موجود.");
    }

    Ok(())
}

async fn is_parent_target(
    parent_id: Uuid,
    entity_type: MorphType<InteractionEntity>,
    entity_id: Uuid,
) -> laravel::Result<bool> {
    let parent = Comment::find(parent_id).await?;

    Ok(parent.is_some_and(|parent| {
        parent.deleted_at.is_none() && parent.entity_type == entity_type && parent.entity_id == entity_id
    }))
}
