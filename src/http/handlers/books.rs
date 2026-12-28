use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::validation::{Sometimes, ValidRequest};
use serde::Serialize;

use crate::http::handlers::options::{author_options, category_options, status_options};
use crate::http::handlers::redirect_to_origin;
use crate::models::{Author, Book, BookStatus, Category, User, UserPolicy};

#[laravel::query]
#[derive(Serialize)]
pub struct BookFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filters): Query<BookFilters>,
) -> laravel::Result<Page> {
    let mut query = Book::query().filter(Book::is_visible());
    if !user.can_view_restricted() {
        query = query.filter(Book::is_restricted.eq(false));
    }

    if !filters.q.is_empty() {
        query = query.filter(
            Book::title.contains(&filters.q)
                | Book::subtitle.contains(&filters.q)
                | Book::isbn.contains(&filters.q)
                | Book::author.contains(&filters.q),
        );
    }

    let books = query.order_by(Book::title).order_by(Book::id).paginate(12).await?;

    Ok(inertia::render("Books/Index", props! { books, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render(
        "Books/Create",
        props! {
            statuses => status_options(BookStatus::ALL, BookStatus::label),
            authors => author_options().await?,
            categories => category_options().await?,
        },
    ))
}

#[laravel::input(fills = Book)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewBook {
    #[validate(required, max_length(500))]
    pub title: String,
    #[validate(max_length(500))]
    pub subtitle: Option<String>,
    #[validate(max_length(500))]
    pub original_title: Option<String>,
    #[validate(max_length(20), unique(Book::isbn))]
    pub isbn: Option<String>,
    #[validate(max_length(255))]
    pub author: Option<String>,
    #[validate(min_value(1), max_value(1500))]
    pub author_death_hijri_year: Option<i32>,
    #[serde(default = "one_volume")]
    #[validate(min_value(1))]
    pub volumes_count: i32,
    #[serde(default)]
    #[validate(min_value(0))]
    pub pages_count: i32,
    #[serde(default)]
    pub status: BookStatus,
    #[serde(default)]
    pub is_restricted: bool,
    #[validate(max_length(50))]
    pub ddc_number: Option<String>,
    #[validate(max_length(50))]
    pub lc_classification: Option<String>,
    pub abstract_text: Option<String>,
    pub description: Option<String>,
    #[validate(max_length(1000))]
    pub cover_path: Option<String>,
    #[validate(max_length(1000))]
    pub file_path: Option<String>,
    #[serde(default)]
    pub is_featured: bool,
    #[fill(skip)]
    #[serde(default)]
    #[validate(max_items(50), each(exists(Author::id)))]
    pub author_ids: Vec<Uuid>,
    #[fill(skip)]
    #[serde(default)]
    #[validate(max_items(50), each(exists(Category::id)))]
    pub category_ids: Vec<Uuid>,
}

pub async fn store(valid: ValidRequest<NewBook>) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    let slug = Book::unique_slug(&input.title).await?;
    let book = create!(Book { slug, ..&input }).await?;

    book.authors().sync(&input.author_ids).await?;
    book.categories().sync(&input.category_ids).await?;

    Ok(redirect_to_origin(&request, redirect!(show, &book)).with("status", "تم إنشاء الكتاب بنجاح"))
}

pub async fn show(user: Authenticated<User>, mut book: Book) -> laravel::Result<Page> {
    ensure_visible(&book)?;
    if book.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذا الكتاب مقيّد الوصول.");
    }
    book.load((
        Book::authors,
        Book::categories.query(|categories| categories.filter(Category::is_visible())),
    ))
    .await?;

    Ok(inertia::render("Books/Show", props! { book }))
}

pub async fn edit(user: Authenticated<User>, mut book: Book) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&book)?;
    if book.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذا الكتاب مقيّد الوصول.");
    }
    book.load((
        Book::authors,
        Book::categories.query(|categories| categories.filter(Category::is_visible())),
    ))
    .await?;

    Ok(inertia::render(
        "Books/Edit",
        props! {
            book,
            statuses => status_options(BookStatus::ALL, BookStatus::label),
            authors => author_options().await?,
            categories => category_options().await?,
        },
    ))
}

#[laravel::input(fills = Book)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateBook {
    #[validate(required, max_length(500))]
    pub title: Sometimes<String>,
    #[validate(max_length(500))]
    pub subtitle: Sometimes<Option<String>>,
    #[validate(max_length(500))]
    pub original_title: Sometimes<Option<String>>,
    #[validate(max_length(20), unique(Book::isbn, ignore = route("book")))]
    pub isbn: Sometimes<Option<String>>,
    #[validate(max_length(255))]
    pub author: Sometimes<Option<String>>,
    #[validate(min_value(1), max_value(1500))]
    pub author_death_hijri_year: Sometimes<Option<i32>>,
    #[validate(min_value(1))]
    pub volumes_count: Sometimes<i32>,
    #[validate(min_value(0))]
    pub pages_count: Sometimes<i32>,
    pub status: Sometimes<BookStatus>,
    pub is_restricted: Sometimes<bool>,
    #[validate(max_length(50))]
    pub ddc_number: Sometimes<Option<String>>,
    #[validate(max_length(50))]
    pub lc_classification: Sometimes<Option<String>>,
    pub abstract_text: Sometimes<Option<String>>,
    pub description: Sometimes<Option<String>>,
    #[validate(max_length(1000))]
    pub cover_path: Sometimes<Option<String>>,
    #[validate(max_length(1000))]
    pub file_path: Sometimes<Option<String>>,
    pub is_featured: Sometimes<bool>,
    #[fill(skip)]
    #[validate(max_items(50), each(exists(Author::id)))]
    pub author_ids: Sometimes<Vec<Uuid>>,
    #[fill(skip)]
    #[validate(max_items(50), each(exists(Category::id)))]
    pub category_ids: Sometimes<Vec<Uuid>>,
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut book: Book,
    valid: ValidRequest<UpdateBook>,
) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    ensure_visible(&book)?;
    if book.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذا الكتاب مقيّد الوصول.");
    }

    update!(book { ..&input }).await?;

    if let Some(author_ids) = input.author_ids.present() {
        book.authors().sync(author_ids).await?;
    }
    if let Some(category_ids) = input.category_ids.present() {
        book.categories().sync(category_ids).await?;
    }

    Ok(redirect_to_origin(&request, redirect!(show, &book)).with("status", "تم تحديث الكتاب بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut book: Book, request: Request) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&book)?;

    update!(book {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(index)).with("status", "تم حذف الكتاب بنجاح"))
}

pub async fn restore(user: Authenticated<User>, mut book: Book, request: Request) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;

    update!(book {
        deleted_at: None::<Timestamp>
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(index)).with("status", "تمت استعادة الكتاب بنجاح"))
}

fn ensure_visible(book: &Book) -> laravel::Result<()> {
    if book.deleted_at.is_some() {
        laravel::abort!(404, "الكتاب غير موجود.");
    }

    Ok(())
}

fn one_volume() -> i32 {
    1
}
