use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{Sometimes, ValidRequest};
use serde::Serialize;

use crate::http::handlers::redirect_to_origin;
use crate::models::{Tag, User, UserPolicy};

#[laravel::query]
#[derive(Serialize)]
pub struct TagFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
    #[validate(max_length(100))]
    pub tag_type: Option<String>,
}

pub async fn index(Query(filters): Query<TagFilters>) -> laravel::Result<Page> {
    let mut query = Tag::query().with_count((Tag::books, Tag::manuscripts, Tag::audios, Tag::videos));

    if !filters.q.is_empty() {
        query = query.filter(Tag::name.contains(&filters.q) | Tag::tag_type.contains(&filters.q));
    }

    if let Some(tag_type) = filters.tag_type.as_deref().filter(|tag_type| !tag_type.is_empty()) {
        query = query.filter(Tag::tag_type.eq(tag_type));
    }

    let tags = query.order_by(Tag::name).order_by(Tag::id).paginate(30).await?;

    Ok(inertia::render("Tags/Index", props! { tags, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render("Tags/Create", props! {}))
}

#[laravel::input(fills = Tag)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewTag {
    #[validate(required, max_length(255))]
    pub name: String,
    #[serde(default = "general_type")]
    #[validate(max_length(100))]
    pub tag_type: String,
}

pub async fn store(valid: ValidRequest<NewTag>) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    let slug = Tag::unique_slug(&input.name).await?;
    let tag = create!(Tag { slug, ..input }).await?;

    Ok(redirect_to_origin(&request, redirect!(show, &tag)).with("status", "تم إنشاء الوسم بنجاح"))
}

pub async fn show(tag: Tag) -> laravel::Result<Page> {
    let tag = Tag::query()
        .with_count((Tag::books, Tag::manuscripts, Tag::audios, Tag::videos))
        .find_or_fail(tag.id)
        .await?;

    Ok(inertia::render("Tags/Show", props! { tag }))
}

pub async fn edit(user: Authenticated<User>, tag: Tag) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render("Tags/Edit", props! { tag }))
}

#[laravel::input(fills = Tag)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateTag {
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    #[validate(max_length(100))]
    pub tag_type: Sometimes<String>,
}

pub async fn update(mut tag: Tag, valid: ValidRequest<UpdateTag>) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    update!(tag { ..input }).await?;

    Ok(redirect_to_origin(&request, redirect!(show, &tag)).with("status", "تم تحديث الوسم بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, tag: Tag, request: Request) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;

    tag.delete().await?;

    Ok(redirect_to_origin(&request, redirect!(index)).with("status", "تم حذف الوسم بنجاح"))
}

fn general_type() -> String {
    "general".to_owned()
}
