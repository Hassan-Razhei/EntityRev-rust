use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, ValidRequest, invalid};
use serde::Serialize;

use crate::http::handlers::redirect_to_origin;
use crate::models::{Audio, Book, Category, Manuscript, User, UserPolicy, Video};

const MAX_QUERY_LENGTH: usize = 100;
const QUERY_TOO_LONG: &str = "كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.";

#[laravel::query]
#[derive(Serialize)]
pub struct CategoryFilters {
    #[default]
    // Keep overlong terms so the page can explain why they were not searched.
    pub q: String,
}

pub async fn index(Query(filters): Query<CategoryFilters>) -> laravel::Result<Page> {
    let term = filters.q.trim();
    let validation_error = (term.chars().count() > MAX_QUERY_LENGTH).then(|| QUERY_TOO_LONG.to_owned());
    let mut query = Category::query().filter(Category::is_visible()).with(Category::parent);

    if validation_error.is_some() {
        query = query.filter(Category::id.eq(Uuid::nil()));
    } else if !term.is_empty() {
        query = query.filter(Category::name.contains(term) | Category::description.contains(term));
    }

    let categories = query
        .order_by(Category::order_index)
        .order_by(Category::name)
        .paginate(20)
        .await?;

    Ok(inertia::render(
        "Categories/Index",
        props! {
            categories,
            filters => CategoryFilters { q: term.to_owned() },
            validation_error,
        },
    ))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render(
        "Categories/Create",
        props! { parents => parent_options(None).await? },
    ))
}

#[laravel::input(fills = Category)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewCategory {
    #[validate(required, max_length(255))]
    pub name: String,
    #[validate(exists(Category::id))]
    pub parent_id: Option<Uuid>,
    pub description: Option<String>,
    #[validate(max_length(100))]
    pub icon: Option<String>,
    #[validate(max_length(50))]
    pub color: Option<String>,
}

pub async fn store(valid: ValidRequest<NewCategory>) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    let slug = Category::unique_slug(&input.name).await?;
    let category = create!(Category { slug, ..input }).await?;

    Ok(redirect_to_origin(&request, redirect!(show, &category)).with("status", "تم إنشاء التصنيف بنجاح"))
}

pub async fn show(category: Category) -> laravel::Result<Page> {
    ensure_visible(&category)?;

    let mut category = Category::query()
        .with_count((
            Category::books.query(|books| books.filter(Book::is_visible())),
            Category::manuscripts.query(|manuscripts| manuscripts.filter(Manuscript::is_visible())),
            Category::audios.query(|audios| audios.filter(Audio::is_visible())),
            Category::videos.query(|videos| videos.filter(Video::is_visible())),
        ))
        .find_or_fail(category.id)
        .await?;
    category
        .load((
            Category::books.query(|books| books.filter(Book::is_visible()).order_by(Book::title)),
            Category::manuscripts
                .query(|manuscripts| manuscripts.filter(Manuscript::is_visible()).order_by(Manuscript::title)),
            Category::audios.query(|audios| audios.filter(Audio::is_visible()).order_by(Audio::title)),
            Category::videos.query(|videos| videos.filter(Video::is_visible()).order_by(Video::title)),
        ))
        .await?;

    let parent = match category.parent_id {
        Some(parent_id) => {
            Category::query()
                .filter(Category::id.eq(parent_id) & Category::is_visible())
                .first()
                .await?
        }
        None => None,
    };
    let children = Category::query()
        .filter(Category::parent_id.eq(category.id) & Category::is_visible())
        .order_by(Category::order_index)
        .order_by(Category::name)
        .get()
        .await?;

    Ok(inertia::render(
        "Categories/Show",
        props! { category, parent, children },
    ))
}

pub async fn edit(user: Authenticated<User>, category: Category) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&category)?;

    Ok(inertia::render(
        "Categories/Edit",
        props! { category, parents => parent_options(Some(category.id)).await? },
    ))
}

#[laravel::input(fills = Category)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateCategory {
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    #[validate(exists(Category::id))]
    pub parent_id: Sometimes<Option<Uuid>>,
    pub description: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub icon: Sometimes<Option<String>>,
    #[validate(max_length(50))]
    pub color: Sometimes<Option<String>>,
}

pub async fn update(mut category: Category, valid: ValidRequest<UpdateCategory>) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    ensure_visible(&category)?;

    if let Some(Some(parent_id)) = input.parent_id.present() {
        if *parent_id == category.id {
            invalid!(parent_id => "لا يمكن أن يكون التصنيف تابعاً لنفسه.");
        }
        if descends_from(*parent_id, category.id).await? {
            invalid!(parent_id => "لا يمكن نقل التصنيف إلى أحد فروعه.");
        }
    }

    update!(category { ..input }).await?;

    Ok(redirect_to_origin(&request, redirect!(show, &category)).with("status", "تم تحديث التصنيف بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut category: Category, request: Request) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&category)?;

    update!(category {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(index)).with("status", "تم حذف التصنيف بنجاح"))
}

fn ensure_visible(category: &Category) -> laravel::Result<()> {
    if category.deleted_at.is_some() {
        laravel::abort!(404, "التصنيف غير موجود.");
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

        current = Category::find(id).await?.and_then(|category| category.parent_id);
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
    let mut query = Category::query().filter(Category::is_visible());

    if let Some(id) = exclude {
        query = query.filter(Category::id.ne(id));
    }

    let parents = query.order_by(Category::name).get().await?;

    Ok(parents
        .into_iter()
        .map(|category| ParentOption {
            id: category.id,
            name: category.name,
        })
        .collect())
}
