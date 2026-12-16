use laravel::Enum;
use laravel::model::{MorphKey, MorphType, join_row, morph};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Audio, Book, ContentNode, Manuscript, Video};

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
    #[default]
    pub position: i32,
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
    /// Whether a visible row of `entity_type` exists with `id`.
    pub async fn exists(entity_type: MorphType<Self>, id: laravel::str::Uuid) -> laravel::Result<bool> {
        match entity_type.name() {
            "book" => {
                Book::query()
                    .filter(Book::is_visible() & Book::id.eq(id))
                    .exists()
                    .await
            }
            "manuscript" => {
                Manuscript::query()
                    .filter(Manuscript::is_visible() & Manuscript::id.eq(id))
                    .exists()
                    .await
            }
            "audio" => {
                Audio::query()
                    .filter(Audio::is_visible() & Audio::id.eq(id))
                    .exists()
                    .await
            }
            "video" => {
                Video::query()
                    .filter(Video::is_visible() & Video::id.eq(id))
                    .exists()
                    .await
            }
            "content_node" => {
                ContentNode::query()
                    .filter(ContentNode::is_visible() & ContentNode::id.eq(id))
                    .exists()
                    .await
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
}
