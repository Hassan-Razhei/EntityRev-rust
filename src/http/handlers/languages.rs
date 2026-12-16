use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid};
use serde::Serialize;

use crate::models::{Audio, Book, Language, LanguageDirection, Manuscript, User, UserPolicy, Video};

#[laravel::query]
#[derive(Serialize)]
pub struct LanguageFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
    pub direction: Option<LanguageDirection>,
}

pub async fn index(Query(filters): Query<LanguageFilters>) -> laravel::Result<Page> {
    let mut query = Language::query();

    if !filters.q.is_empty() {
        query = query.filter(
            Language::name_arabic.contains(&filters.q)
                | Language::name_native.contains(&filters.q)
                | Language::code.contains(&filters.q),
        );
    }

    if let Some(direction) = filters.direction {
        query = query.filter(Language::direction.eq(direction));
    }

    let languages = query
        .order_by(Language::name_arabic)
        .order_by(Language::id)
        .paginate(20)
        .await?;

    Ok(inertia::render("Languages/Index", props! { languages, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render(
        "Languages/Create",
        props! { directions => direction_options() },
    ))
}

#[laravel::input(fills = Language)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewLanguage {
    #[validate(required, max_length(10), unique(Language::code))]
    pub code: String,
    #[validate(required, max_length(100), unique(Language::name_arabic))]
    pub name_arabic: String,
    #[validate(required, max_length(100))]
    pub name_native: String,
    #[serde(default)]
    pub direction: LanguageDirection,
    #[serde(default = "active_by_default")]
    pub is_active: bool,
}

pub async fn store(Valid(input): Valid<NewLanguage>) -> laravel::Result<Redirect> {
    let language = create!(Language { ..input }).await?;

    Ok(redirect!(show, &language).with("status", "تم إضافة اللغة بنجاح"))
}

pub async fn show(language: Language) -> laravel::Result<Page> {
    let usage = LanguageUsage {
        books: Book::query()
            .filter(Book::original_language_id.eq(language.id) | Book::translation_language_id.eq(language.id))
            .count()
            .await?,
        manuscripts: Manuscript::query()
            .filter(Manuscript::language_id.eq(language.id))
            .count()
            .await?,
        audios: Audio::query()
            .filter(Audio::language_id.eq(language.id))
            .count()
            .await?,
        videos: Video::query()
            .filter(Video::language_id.eq(language.id))
            .count()
            .await?,
    };

    Ok(inertia::render("Languages/Show", props! { language, usage }))
}

pub async fn edit(user: Authenticated<User>, language: Language) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render(
        "Languages/Edit",
        props! { language, directions => direction_options() },
    ))
}

#[laravel::input(fills = Language)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateLanguage {
    #[validate(required, max_length(10), unique(Language::code, ignore = route("language")))]
    pub code: Sometimes<String>,
    #[validate(required, max_length(100), unique(Language::name_arabic, ignore = route("language")))]
    pub name_arabic: Sometimes<String>,
    #[validate(required, max_length(100))]
    pub name_native: Sometimes<String>,
    pub direction: Sometimes<LanguageDirection>,
    pub is_active: Sometimes<bool>,
}

pub async fn update(mut language: Language, Valid(input): Valid<UpdateLanguage>) -> laravel::Result<Redirect> {
    update!(language { ..input }).await?;

    Ok(redirect!(show, &language).with("status", "تم تحديث اللغة بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, language: Language) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;

    language.delete().await?;

    Ok(redirect!(index).with("status", "تم حذف اللغة بنجاح"))
}

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn bulk_destroy(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    Language::query()
        .filter(Language::id.is_in(&input.ids))
        .delete()
        .await?;

    Ok(redirect!(index).with("status", "تم حذف اللغات المحددة بنجاح"))
}

#[derive(Serialize)]
pub struct DirectionOption {
    pub value: LanguageDirection,
    pub label: &'static str,
}

fn direction_options() -> Vec<DirectionOption> {
    LanguageDirection::ALL
        .into_iter()
        .map(|direction| DirectionOption {
            value: direction,
            label: direction.label(),
        })
        .collect()
}

fn active_by_default() -> bool {
    true
}

#[derive(Serialize)]
pub struct LanguageUsage {
    pub books: u64,
    pub manuscripts: u64,
    pub audios: u64,
    pub videos: u64,
}
