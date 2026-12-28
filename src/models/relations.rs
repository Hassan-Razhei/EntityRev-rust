use laravel::Enum;
use laravel::model::{MorphKey, MorphType, join_row, morph};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Audio, Book, ContentNode, Manuscript, StudioEntityType, Video};

/// The entity types the `authorables` join table can point at.
#[morph]
pub enum AuthorableEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

#[join_row(table = "authorables")]
pub struct Authorable {
    pub authorable: MorphKey<AuthorableEntity>,
}

/// The entity types the `categorizables` join table can point at.
#[morph]
pub enum CategorizableEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

#[join_row(table = "categorizables")]
pub struct Categorizable {
    pub entity: MorphKey<CategorizableEntity>,
}

/// The entity types the `taggables` join table can point at.
#[morph]
pub enum TaggableEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

#[join_row(table = "taggables")]
pub struct Tagging {
    pub entity: MorphKey<TaggableEntity>,
}

/// The entity types the `bookables` join table can point at.
#[morph]
pub enum BookableEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

/// A contributor's role on a bookable entity, matching the table's check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum BookableRole {
    #[default]
    Contributor,
    Investigator,
    Scribe,
    Translator,
    Reviser,
    Reader,
    Commentator,
    PrefaceWriter,
}

impl BookableRole {
    /// Every role, in the order the check constraint lists them.
    pub const ALL: [Self; 8] = [
        Self::Contributor,
        Self::Investigator,
        Self::Scribe,
        Self::Translator,
        Self::Reviser,
        Self::Reader,
        Self::Commentator,
        Self::PrefaceWriter,
    ];

    /// The role's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Contributor => "مساهم",
            Self::Investigator => "محقق",
            Self::Scribe => "ناسخ",
            Self::Translator => "مترجم",
            Self::Reviser => "مراجع",
            Self::Reader => "قارئ",
            Self::Commentator => "معلّق",
            Self::PrefaceWriter => "كاتب مقدمة",
        }
    }
}

#[join_row(table = "bookables")]
pub struct Bookable {
    pub bookable: MorphKey<BookableEntity>,
    pub role: BookableRole,
    #[default]
    pub order_index: i32,
}

/// The content entity types the `seriables` join table links to a series.
#[morph]
pub enum SeriableEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

#[join_row(table = "seriables")]
pub struct Seriable {
    pub entity: MorphKey<SeriableEntity>,
    pub position: Option<i32>,
}

/// The content entity types the `collectables` join table links to a collection.
#[morph]
pub enum CollectableEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

#[join_row(table = "collectables")]
pub struct Collectable {
    pub entity: MorphKey<CollectableEntity>,
    #[default]
    pub order_column: i32,
    pub added_at: Timestamp,
}

/// The content entity types a stored edition (`versions`) can describe.
#[morph]
pub enum VersionableEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

/// The entity types interactions (comments, notes, activities and deletions) can point at.
#[morph]
pub enum InteractionEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
    ContentNode(ContentNode),
}

impl InteractionEntity {
    /// Whether a visible row of `entity_type` exists with `id` and is readable by the caller.
    pub async fn exists(
        entity_type: MorphType<Self>,
        id: laravel::str::Uuid,
        can_view_restricted: bool,
    ) -> laravel::Result<bool> {
        match entity_type.name() {
            "book" => visible_entity(StudioEntityType::Book, id, can_view_restricted).await,
            "manuscript" => visible_entity(StudioEntityType::Manuscript, id, can_view_restricted).await,
            "audio" => visible_entity(StudioEntityType::Audio, id, can_view_restricted).await,
            "video" => visible_entity(StudioEntityType::Video, id, can_view_restricted).await,
            "content_node" => {
                let Some(node) = ContentNode::query()
                    .filter(ContentNode::is_visible() & ContentNode::id.eq(id))
                    .first()
                    .await?
                else {
                    return Ok(false);
                };

                let restricted = match node.entity_type {
                    StudioEntityType::Book => Book::query()
                        .filter(Book::id.eq(node.entity_id))
                        .first()
                        .await?
                        .map(|value| value.is_restricted),
                    StudioEntityType::Manuscript => Manuscript::query()
                        .filter(Manuscript::id.eq(node.entity_id))
                        .first()
                        .await?
                        .map(|value| value.is_restricted),
                    StudioEntityType::Audio => Audio::query()
                        .filter(Audio::id.eq(node.entity_id))
                        .first()
                        .await?
                        .map(|value| value.is_restricted),
                    StudioEntityType::Video => Video::query()
                        .filter(Video::id.eq(node.entity_id))
                        .first()
                        .await?
                        .map(|value| value.is_restricted),
                };

                Ok(matches!(restricted, Some(true)) && !can_view_restricted || restricted.is_none())
            }
            _ => Ok(false),
        }
    }

    /// The Arabic label of a stored morph name.
    pub fn type_label(name: &str) -> &'static str {
        match name {
            "book" => "كتاب",
            "manuscript" => "مخطوطة",
            "audio" => "صوتي",
            "video" => "مرئي",
            "content_node" => "عقدة محتوى",
            _ => "كيان",
        }
    }

    pub fn id(&self) -> laravel::str::Uuid {
        match self {
            Self::Book(value) => value.id,
            Self::Manuscript(value) => value.id,
            Self::Audio(value) => value.id,
            Self::Video(value) => value.id,
            Self::ContentNode(value) => value.id,
        }
    }

    pub fn title(&self) -> &str {
        match self {
            Self::Book(value) => &value.title,
            Self::Manuscript(value) => &value.title,
            Self::Audio(value) => &value.title,
            Self::Video(value) => &value.title,
            Self::ContentNode(value) => &value.title,
        }
    }

    pub fn type_value(&self) -> &'static str {
        match self {
            Self::Book(_) => "book",
            Self::Manuscript(_) => "manuscript",
            Self::Audio(_) => "audio",
            Self::Video(_) => "video",
            Self::ContentNode(_) => "content_node",
        }
    }

    pub async fn is_restricted(&self) -> laravel::Result<bool> {
        match self {
            Self::Book(value) => Ok(value.is_restricted),
            Self::Manuscript(value) => Ok(value.is_restricted),
            Self::Audio(value) => Ok(value.is_restricted),
            Self::Video(value) => Ok(value.is_restricted),
            Self::ContentNode(node) => Ok(match node.entity_type {
                StudioEntityType::Book => Book::query()
                    .filter(Book::id.eq(node.entity_id))
                    .first()
                    .await?
                    .is_some_and(|value| value.is_restricted),
                StudioEntityType::Manuscript => Manuscript::query()
                    .filter(Manuscript::id.eq(node.entity_id))
                    .first()
                    .await?
                    .is_some_and(|value| value.is_restricted),
                StudioEntityType::Audio => Audio::query()
                    .filter(Audio::id.eq(node.entity_id))
                    .first()
                    .await?
                    .is_some_and(|value| value.is_restricted),
                StudioEntityType::Video => Video::query()
                    .filter(Video::id.eq(node.entity_id))
                    .first()
                    .await?
                    .is_some_and(|value| value.is_restricted),
            }),
        }
    }
}

async fn visible_entity(
    entity_type: StudioEntityType,
    id: laravel::str::Uuid,
    can_view_restricted: bool,
) -> laravel::Result<bool> {
    match entity_type {
        StudioEntityType::Book => Ok(Book::query()
            .filter(Book::is_visible() & Book::id.eq(id))
            .first()
            .await?
            .is_some_and(|book| can_view_restricted || !book.is_restricted)),
        StudioEntityType::Manuscript => Ok(Manuscript::query()
            .filter(Manuscript::is_visible() & Manuscript::id.eq(id))
            .first()
            .await?
            .is_some_and(|manuscript| can_view_restricted || !manuscript.is_restricted)),
        StudioEntityType::Audio => Ok(Audio::query()
            .filter(Audio::is_visible() & Audio::id.eq(id))
            .first()
            .await?
            .is_some_and(|audio| can_view_restricted || !audio.is_restricted)),
        StudioEntityType::Video => Ok(Video::query()
            .filter(Video::is_visible() & Video::id.eq(id))
            .first()
            .await?
            .is_some_and(|video| can_view_restricted || !video.is_restricted)),
    }
}
