use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid, invalid};
use serde::Serialize;

use crate::models::{Topic, User, UserPolicy};

#[laravel::query]
#[derive(Serialize)]
pub struct TopicFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
}

pub async fn index(Query(filters): Query<TopicFilters>) -> laravel::Result<Page> {
    let mut query = Topic::query().filter(Topic::is_visible()).with(Topic::parent);

    if !filters.q.is_empty() {
        query = query.filter(Topic::name.contains(&filters.q) | Topic::description.contains(&filters.q));
    }

    let topics = query.order_by(Topic::name).paginate(12).await?;

    Ok(inertia::render("Topics/Index", props! { topics, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render(
        "Topics/Create",
        props! { parents => parent_options(None).await? },
    ))
}

#[laravel::input(fills = Topic)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewTopic {
    #[validate(required, max_length(255))]
    pub name: String,
    #[validate(exists(Topic::id))]
    pub parent_id: Option<Uuid>,
    pub description: Option<String>,
}

pub async fn store(Valid(input): Valid<NewTopic>) -> laravel::Result<Redirect> {
    let slug = Topic::unique_slug(&input.name).await?;
    let topic = create!(Topic { slug, ..input }).await?;

    Ok(redirect!(show, &topic).with("status", "تم إضافة الموضوع بنجاح"))
}

pub async fn show(topic: Topic) -> laravel::Result<Page> {
    ensure_visible(&topic)?;

    let topic = Topic::query().with_count(Topic::books).find_or_fail(topic.id).await?;

    let parent = match topic.parent_id {
        Some(parent_id) => {
            Topic::query()
                .filter(Topic::id.eq(parent_id) & Topic::is_visible())
                .first()
                .await?
        }
        None => None,
    };
    let children = Topic::query()
        .filter(Topic::parent_id.eq(topic.id) & Topic::is_visible())
        .order_by(Topic::name)
        .get()
        .await?;

    Ok(inertia::render("Topics/Show", props! { topic, parent, children }))
}

pub async fn edit(user: Authenticated<User>, topic: Topic) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&topic)?;

    Ok(inertia::render(
        "Topics/Edit",
        props! { topic, parents => parent_options(Some(topic.id)).await? },
    ))
}

#[laravel::input(fills = Topic)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateTopic {
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    #[validate(exists(Topic::id))]
    pub parent_id: Sometimes<Option<Uuid>>,
    pub description: Sometimes<Option<String>>,
}

pub async fn update(mut topic: Topic, Valid(input): Valid<UpdateTopic>) -> laravel::Result<Redirect> {
    ensure_visible(&topic)?;

    if let Some(Some(parent_id)) = input.parent_id.present() {
        if *parent_id == topic.id {
            invalid!(parent_id => "لا يمكن أن يكون الموضوع تابعاً لنفسه.");
        }
        if descends_from(*parent_id, topic.id).await? {
            invalid!(parent_id => "لا يمكن نقل الموضوع إلى أحد فروعه.");
        }
    }

    update!(topic { ..input }).await?;

    Ok(redirect!(show, &topic).with("status", "تم تحديث الموضوع بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut topic: Topic) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&topic)?;

    update!(topic {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف الموضوع بنجاح"))
}

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn bulk_destroy(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    update!(Topic::query().filter(Topic::id.is_in(&input.ids) & Topic::is_visible()) {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف الموضوعات المحددة بنجاح"))
}

fn ensure_visible(topic: &Topic) -> laravel::Result<()> {
    if topic.deleted_at.is_some() {
        laravel::abort!(404, "الموضوع غير موجود.");
    }

    Ok(())
}

/// Whether `candidate` is `ancestor` itself or one of its descendants.
async fn descends_from(candidate: Uuid, ancestor: Uuid) -> laravel::Result<bool> {
    let mut current = Some(candidate);

    for _ in 0..100 {
        let Some(id) = current else {
            return Ok(false);
        };
        if id == ancestor {
            return Ok(true);
        }

        current = Topic::find(id).await?.and_then(|topic| topic.parent_id);
    }

    // A tree this deep is already broken; refusing the move is the safe answer.
    Ok(true)
}

#[derive(Serialize)]
pub struct ParentOption {
    pub id: Uuid,
    pub name: String,
}

async fn parent_options(exclude: Option<Uuid>) -> laravel::Result<Vec<ParentOption>> {
    let mut query = Topic::query().filter(Topic::is_visible());

    if let Some(id) = exclude {
        query = query.filter(Topic::id.ne(id));
    }

    let parents = query.order_by(Topic::name).get().await?;

    Ok(parents
        .into_iter()
        .map(|topic| ParentOption {
            id: topic.id,
            name: topic.name,
        })
        .collect())
}
