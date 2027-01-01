use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::validation::{Sometimes, ValidRequest, invalid};
use serde::Serialize;

use crate::http::handlers::options::{author_options, book_options, category_options, status_options};
use crate::http::handlers::redirect_to_origin;
use crate::models::{
    Author, Book, Category, CompletenessStatus, Manuscript, ManuscriptStatus, User, UserPolicy, Version,
};

const MAX_QUERY_LENGTH: usize = 100;
const QUERY_TOO_LONG: &str = "كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.";

#[laravel::query]
#[derive(Serialize)]
pub struct ManuscriptFilters {
    #[default]
    // Keep overlong terms so the page can explain why they were not searched.
    pub q: String,
    pub status: Option<ManuscriptStatus>,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filters): Query<ManuscriptFilters>,
) -> laravel::Result<Page> {
    let term = filters.q.trim();
    let status = filters.status;
    let validation_error = (term.chars().count() > MAX_QUERY_LENGTH).then(|| QUERY_TOO_LONG.to_owned());
    let mut query = Manuscript::query().filter(Manuscript::is_visible());
    if !user.can_view_restricted() {
        query = query.filter(Manuscript::is_restricted.eq(false));
    }

    if validation_error.is_some() {
        query = query.filter(Manuscript::id.eq(Uuid::nil()));
    } else if !term.is_empty() {
        query = query.filter(
            Manuscript::title.contains(term)
                | Manuscript::original_title.contains(term)
                | Manuscript::work_code.contains(term)
                | Manuscript::catalog_number.contains(term)
                | Manuscript::scribe.contains(term)
                | Manuscript::repository.contains(term)
                | Manuscript::shelf_mark.contains(term),
        );
    }

    if let Some(status) = status {
        query = query.filter(Manuscript::status.eq(status));
    }

    let manuscripts = query
        .order_by(Manuscript::title)
        .order_by(Manuscript::id)
        .paginate(12)
        .await?;

    Ok(inertia::render(
        "Manuscripts/Index",
        props! {
            manuscripts,
            filters => ManuscriptFilters { q: term.to_owned(), status },
            validation_error,
            statuses => status_options(ManuscriptStatus::ALL, ManuscriptStatus::label),
        },
    ))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render(
        "Manuscripts/Create",
        props! {
            statuses => status_options(ManuscriptStatus::ALL, ManuscriptStatus::label),
            completeness_statuses => status_options(CompletenessStatus::ALL, CompletenessStatus::label),
            authors => author_options().await?,
            categories => category_options().await?,
            books => book_options(user.can_view_restricted()).await?,
        },
    ))
}

#[laravel::input(fills = Manuscript)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewManuscript {
    #[validate(required, max_length(500))]
    pub title: String,
    #[validate(max_length(500))]
    pub original_title: Option<String>,
    #[validate(max_length(50))]
    pub work_code: Option<String>,
    #[validate(max_length(20))]
    pub copy_symbol: Option<String>,
    #[serde(default)]
    pub status: ManuscriptStatus,
    #[serde(default)]
    pub is_restricted: bool,
    #[validate(max_length(100))]
    pub catalog_number: Option<String>,
    #[validate(exists(Book::id))]
    pub book_id: Option<Uuid>,
    #[validate(max_length(255))]
    pub parts: Option<String>,
    #[serde(default)]
    pub is_autograph: bool,
    #[serde(default)]
    pub completeness_status: CompletenessStatus,
    #[validate(max_length(255))]
    pub scribe: Option<String>,
    #[validate(max_length(255))]
    pub copy_date: Option<String>,
    #[validate(min_value(1), max_value(1500))]
    pub copy_hijri_year: Option<i32>,
    #[validate(min_value(1), max_value(21))]
    pub century: Option<i32>,
    #[validate(max_length(100))]
    pub script_type: Option<String>,
    #[validate(max_length(100))]
    pub material_type: Option<String>,
    #[validate(min_value(0))]
    pub folios_count: Option<i32>,
    #[serde(default)]
    #[validate(min_value(0))]
    pub pages_count: i32,
    #[validate(min_value(0))]
    pub quires_count: Option<i32>,
    #[validate(min_value(1))]
    pub lines_per_page: Option<i32>,
    #[validate(max_length(255))]
    pub repository: Option<String>,
    #[validate(max_length(100))]
    pub shelf_mark: Option<String>,
    #[validate(max_length(255))]
    pub collection_name: Option<String>,
    #[validate(max_length(100))]
    pub country: Option<String>,
    #[validate(max_length(100))]
    pub city: Option<String>,
    pub incipit: Option<String>,
    pub explicit: Option<String>,
    pub colophon: Option<String>,
    pub inscriptions: Option<String>,
    #[validate(max_length(1000))]
    pub cover_path: Option<String>,
    #[validate(max_length(1000))]
    pub file_path: Option<String>,
    pub description: Option<String>,
    pub notes: Option<String>,
    #[serde(default)]
    pub is_verified: bool,
    #[fill(skip)]
    #[serde(default)]
    #[validate(max_items(50), each(exists(Author::id)))]
    pub author_ids: Vec<Uuid>,
    #[fill(skip)]
    #[serde(default)]
    #[validate(max_items(50), each(exists(Category::id)))]
    pub category_ids: Vec<Uuid>,
}

pub async fn store(valid: ValidRequest<NewManuscript>) -> laravel::Result<Redirect> {
    let (mut input, request) = valid.into_parts();
    input.copy_symbol = normalize_copy_symbol(input.copy_symbol);
    if copy_symbol_taken(input.work_code.as_deref(), input.copy_symbol.as_deref(), None).await? {
        invalid!(copy_symbol => "رمز النسخة مستخدم مسبقًا داخل نفس المصنف.");
    }
    let slug = Manuscript::unique_slug(&input.title).await?;
    let manuscript = match create!(Manuscript { slug, ..&input }).await {
        Ok(manuscript) => manuscript,
        Err(error) if is_copy_symbol_conflict(&error) => {
            invalid!(copy_symbol => "رمز النسخة مستخدم مسبقًا داخل نفس المصنف.");
        }
        Err(error) => return Err(error),
    };

    manuscript.authors().sync(&input.author_ids).await?;
    manuscript.categories().sync(&input.category_ids).await?;

    Ok(redirect_to_origin(&request, redirect!(show, &manuscript)).with("status", "تم إنشاء المخطوطة بنجاح"))
}

pub async fn show(user: Authenticated<User>, mut manuscript: Manuscript) -> laravel::Result<Page> {
    ensure_visible(&manuscript)?;
    if manuscript.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذه المخطوطة مقيّدة الوصول.");
    }
    manuscript
        .load((
            Manuscript::authors,
            Manuscript::categories.query(|categories| categories.filter(Category::is_visible())),
        ))
        .await?;
    manuscript
        .load((
            Manuscript::book.query(|book| book.filter(Book::is_visible())),
            Manuscript::versions.query(|versions| {
                versions
                    .filter(Version::is_visible())
                    .with((Version::publisher, Version::language, Version::shelf))
                    .order_by(Version::edition_number)
            }),
        ))
        .await?;

    Ok(inertia::render("Manuscripts/Show", props! { manuscript }))
}

pub async fn edit(user: Authenticated<User>, mut manuscript: Manuscript) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&manuscript)?;
    if manuscript.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذا المخطوطة مقيّد الوصول.");
    }
    manuscript
        .load((
            Manuscript::authors,
            Manuscript::categories.query(|categories| categories.filter(Category::is_visible())),
        ))
        .await?;

    Ok(inertia::render(
        "Manuscripts/Edit",
        props! {
            manuscript,
            statuses => status_options(ManuscriptStatus::ALL, ManuscriptStatus::label),
            completeness_statuses => status_options(CompletenessStatus::ALL, CompletenessStatus::label),
            authors => author_options().await?,
            categories => category_options().await?,
            books => book_options(user.can_view_restricted()).await?,
        },
    ))
}

#[laravel::input(fills = Manuscript)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateManuscript {
    #[validate(required, max_length(500))]
    pub title: Sometimes<String>,
    #[validate(max_length(500))]
    pub original_title: Sometimes<Option<String>>,
    #[validate(max_length(50))]
    pub work_code: Sometimes<Option<String>>,
    #[validate(max_length(20))]
    pub copy_symbol: Sometimes<Option<String>>,
    pub status: Sometimes<ManuscriptStatus>,
    pub is_restricted: Sometimes<bool>,
    #[validate(max_length(100))]
    pub catalog_number: Sometimes<Option<String>>,
    #[validate(exists(Book::id))]
    pub book_id: Sometimes<Option<Uuid>>,
    #[validate(max_length(255))]
    pub parts: Sometimes<Option<String>>,
    pub is_autograph: Sometimes<bool>,
    pub completeness_status: Sometimes<CompletenessStatus>,
    #[validate(max_length(255))]
    pub scribe: Sometimes<Option<String>>,
    #[validate(max_length(255))]
    pub copy_date: Sometimes<Option<String>>,
    #[validate(min_value(1), max_value(1500))]
    pub copy_hijri_year: Sometimes<Option<i32>>,
    #[validate(min_value(1), max_value(21))]
    pub century: Sometimes<Option<i32>>,
    #[validate(max_length(100))]
    pub script_type: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub material_type: Sometimes<Option<String>>,
    #[validate(min_value(0))]
    pub folios_count: Sometimes<Option<i32>>,
    #[validate(min_value(0))]
    pub pages_count: Sometimes<i32>,
    #[validate(min_value(0))]
    pub quires_count: Sometimes<Option<i32>>,
    #[validate(min_value(1))]
    pub lines_per_page: Sometimes<Option<i32>>,
    #[validate(max_length(255))]
    pub repository: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub shelf_mark: Sometimes<Option<String>>,
    #[validate(max_length(255))]
    pub collection_name: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub country: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub city: Sometimes<Option<String>>,
    pub incipit: Sometimes<Option<String>>,
    pub explicit: Sometimes<Option<String>>,
    pub colophon: Sometimes<Option<String>>,
    pub inscriptions: Sometimes<Option<String>>,
    #[validate(max_length(1000))]
    pub cover_path: Sometimes<Option<String>>,
    #[validate(max_length(1000))]
    pub file_path: Sometimes<Option<String>>,
    pub description: Sometimes<Option<String>>,
    pub notes: Sometimes<Option<String>>,
    pub is_verified: Sometimes<bool>,
    #[fill(skip)]
    #[validate(max_items(50), each(exists(Author::id)))]
    pub author_ids: Sometimes<Vec<Uuid>>,
    #[fill(skip)]
    #[validate(max_items(50), each(exists(Category::id)))]
    pub category_ids: Sometimes<Vec<Uuid>>,
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut manuscript: Manuscript,
    valid: ValidRequest<UpdateManuscript>,
) -> laravel::Result<Redirect> {
    let (mut input, request) = valid.into_parts();
    ensure_visible(&manuscript)?;
    if manuscript.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذا المخطوطة مقيّد الوصول.");
    }

    input.copy_symbol = normalize_sometimes_copy_symbol(input.copy_symbol);
    let effective_work_code = input
        .work_code
        .present()
        .map(|code| code.as_deref())
        .unwrap_or(manuscript.work_code.as_deref());
    let effective_copy_symbol = input
        .copy_symbol
        .present()
        .map(|symbol| symbol.as_deref())
        .unwrap_or(manuscript.copy_symbol.as_deref());
    if copy_symbol_taken(effective_work_code, effective_copy_symbol, Some(manuscript.id)).await? {
        invalid!(copy_symbol => "رمز النسخة مستخدم مسبقًا داخل نفس المصنف.");
    }

    if let Err(error) = update!(manuscript { ..&input }).await {
        if is_copy_symbol_conflict(&error) {
            invalid!(copy_symbol => "رمز النسخة مستخدم مسبقًا داخل نفس المصنف.");
        }
        return Err(error);
    }

    if let Some(author_ids) = input.author_ids.present() {
        manuscript.authors().sync(author_ids).await?;
    }
    if let Some(category_ids) = input.category_ids.present() {
        manuscript.categories().sync(category_ids).await?;
    }

    Ok(redirect_to_origin(&request, redirect!(show, &manuscript)).with("status", "تم تحديث المخطوطة بنجاح"))
}

pub async fn destroy(
    user: Authenticated<User>,
    mut manuscript: Manuscript,
    request: Request,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&manuscript)?;

    update!(manuscript {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(index)).with("status", "تم حذف المخطوطة بنجاح"))
}

pub async fn restore(
    user: Authenticated<User>,
    mut manuscript: Manuscript,
    request: Request,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;

    update!(manuscript {
        deleted_at: None::<Timestamp>
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(index)).with("status", "تمت استعادة المخطوطة بنجاح"))
}

pub(crate) fn ensure_visible(manuscript: &Manuscript) -> laravel::Result<()> {
    if manuscript.deleted_at.is_some() {
        laravel::abort!(404, "المخطوطة غير موجودة.");
    }

    Ok(())
}

fn is_copy_symbol_conflict(error: &laravel::Error) -> bool {
    if !laravel::db::is_unique_violation(error) {
        return false;
    }

    error
        .downcast_ref::<laravel::db::DatabaseError>()
        .and_then(|error| error.as_server_error())
        .and_then(|error| error.constraint.as_deref())
        == Some("uq_manuscripts_work_copy_symbol")
}

async fn copy_symbol_taken(
    work_code: Option<&str>,
    copy_symbol: Option<&str>,
    ignore_id: Option<Uuid>,
) -> laravel::Result<bool> {
    let Some(work_code) = work_code.filter(|code| !code.trim().is_empty()) else {
        return Ok(false);
    };
    let Some(copy_symbol) = copy_symbol else {
        return Ok(false);
    };

    let mut query =
        Manuscript::query().filter(Manuscript::work_code.eq(work_code) & Manuscript::copy_symbol.eq(copy_symbol));
    if let Some(id) = ignore_id {
        query = query.filter(Manuscript::id.ne(id));
    }

    query.exists().await
}

fn normalize_sometimes_copy_symbol(symbol: Sometimes<Option<String>>) -> Sometimes<Option<String>> {
    match symbol {
        Sometimes::Missing => Sometimes::Missing,
        Sometimes::Present(value) => Sometimes::Present(normalize_copy_symbol(value)),
    }
}

fn normalize_copy_symbol(symbol: Option<String>) -> Option<String> {
    symbol
        .map(|symbol| symbol.trim().to_owned())
        .filter(|symbol| !symbol.is_empty())
}
