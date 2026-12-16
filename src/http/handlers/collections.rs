use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, joined, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid, invalid};
use serde::Serialize;

use crate::models::{Audio, Book, Collectable, Collection, Manuscript, User, UserPolicy, Video};

#[laravel::query]
#[derive(Serialize)]
pub struct CollectionFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
}

pub async fn index(Query(filters): Query<CollectionFilters>) -> laravel::Result<Page> {
    let mut query = Collection::query()
        .filter(Collection::is_visible())
        .with(Collection::user);

    if !filters.q.is_empty() {
        query = query.filter(Collection::name.contains(&filters.q) | Collection::description.contains(&filters.q));
    }

    let collections = query.order_by(Collection::name).paginate(15).await?;

    Ok(inertia::render("Collections/Index", props! { collections, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render("Collections/Create", props! {}))
}

#[laravel::input(fills = Collection)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewCollection {
    #[validate(required, max_length(255))]
    pub name: String,
    pub description: Option<String>,
    #[serde(default)]
    pub is_public: bool,
}

pub async fn store(user: Authenticated<User>, Valid(input): Valid<NewCollection>) -> laravel::Result<Redirect> {
    let slug = Collection::unique_slug(&input.name).await?;
    let collection = create!(Collection {
        slug: Some(slug),
        user_id: Some(user.id),
        ..input
    })
    .await?;

    Ok(redirect!(show, &collection).with("status", "تم إنشاء المجموعة بنجاح"))
}

pub async fn show(mut collection: Collection) -> laravel::Result<Page> {
    ensure_visible(&collection)?;
    collection.load(Collection::user).await?;

    Ok(inertia::render("Collections/Show", props! { collection }))
}

pub async fn edit(user: Authenticated<User>, collection: Collection) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&collection)?;

    Ok(inertia::render("Collections/Edit", props! { collection }))
}

#[laravel::input(fills = Collection)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateCollection {
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    pub description: Sometimes<Option<String>>,
    pub is_public: Sometimes<bool>,
}

pub async fn update(mut collection: Collection, Valid(input): Valid<UpdateCollection>) -> laravel::Result<Redirect> {
    ensure_visible(&collection)?;

    update!(collection { ..input }).await?;

    Ok(redirect!(index).with("status", "تم تحديث المجموعة بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut collection: Collection) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&collection)?;

    update!(collection {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف المجموعة بنجاح"))
}

#[laravel::input]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct AttachEntity {
    #[validate(required, one_of("book", "manuscript", "audio", "video"))]
    pub entity_type: String,
    #[validate(required)]
    pub entity_id: Uuid,
}

pub async fn attach_entity(mut collection: Collection, Valid(input): Valid<AttachEntity>) -> laravel::Result<Redirect> {
    ensure_visible(&collection)?;

    let order_column = collection.items_count + 1;

    let attached = match input.entity_type.as_str() {
        "book" => {
            let Some(book) = Book::query()
                .filter(Book::is_visible() & Book::id.eq(input.entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if collection.books().find(book.id).await?.is_some() {
                false
            } else {
                collection
                    .books()
                    .attach((
                        &book,
                        joined!(Collectable {
                            order_column,
                            added_at: laravel::now(),
                        }),
                    ))
                    .await?;
                true
            }
        }
        "manuscript" => {
            let Some(manuscript) = Manuscript::query()
                .filter(Manuscript::is_visible() & Manuscript::id.eq(input.entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if collection.manuscripts().find(manuscript.id).await?.is_some() {
                false
            } else {
                collection
                    .manuscripts()
                    .attach((
                        &manuscript,
                        joined!(Collectable {
                            order_column,
                            added_at: laravel::now(),
                        }),
                    ))
                    .await?;
                true
            }
        }
        "audio" => {
            let Some(audio) = Audio::query()
                .filter(Audio::is_visible() & Audio::id.eq(input.entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if collection.audios().find(audio.id).await?.is_some() {
                false
            } else {
                collection
                    .audios()
                    .attach((
                        &audio,
                        joined!(Collectable {
                            order_column,
                            added_at: laravel::now(),
                        }),
                    ))
                    .await?;
                true
            }
        }
        "video" => {
            let Some(video) = Video::query()
                .filter(Video::is_visible() & Video::id.eq(input.entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if collection.videos().find(video.id).await?.is_some() {
                false
            } else {
                collection
                    .videos()
                    .attach((
                        &video,
                        joined!(Collectable {
                            order_column,
                            added_at: laravel::now(),
                        }),
                    ))
                    .await?;
                true
            }
        }
        _ => unreachable!("the entity type is validated against the four supported kinds"),
    };

    if attached {
        update!(collection { items_count += 1 }).await?;
    }

    Ok(redirect!(show, &collection).with("status", "تمت إضافة العنصر إلى المجموعة بنجاح"))
}

fn ensure_visible(collection: &Collection) -> laravel::Result<()> {
    if collection.deleted_at.is_some() {
        laravel::abort!(404, "المجموعة غير موجودة.");
    }

    Ok(())
}
