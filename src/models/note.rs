use laravel::Enum;
use laravel::auth::policy;
use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, IntoCreate, MorphTo, MorphType, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::relations::InteractionEntity;
use crate::models::{Book, ContentNode, User};

/// The highlight color of a note, matching the table's check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum NoteHighlightColor {
    #[default]
    Yellow,
    Green,
    Blue,
    Pink,
    Orange,
    Purple,
}

impl NoteHighlightColor {
    /// Every color, in the order the check constraint lists them.
    pub const ALL: [Self; 6] = [
        Self::Yellow,
        Self::Green,
        Self::Blue,
        Self::Pink,
        Self::Orange,
        Self::Purple,
    ];

    /// The color's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Yellow => "أصفر",
            Self::Green => "أخضر",
            Self::Blue => "أزرق",
            Self::Pink => "وردي",
            Self::Orange => "برتقالي",
            Self::Purple => "بنفسجي",
        }
    }
}

/// A research note or annotation on a content entity or a content node.
#[model]
pub struct Note {
    pub id: Uuid,
    pub user_id: Uuid,
    pub entity_type: MorphType<InteractionEntity>,
    pub entity_id: Uuid,
    pub node_id: Option<Uuid>,
    pub anchor_id: Option<String>,
    pub highlight_text: Option<String>,
    #[default]
    pub highlight_color: NoteHighlightColor,
    pub content: String,
    #[default]
    pub is_private: bool,
    pub title: Option<String>,
    #[default]
    pub metadata: serde_json::Value,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[belongs_to]
    pub user: BelongsTo<User>,
    #[morph_to]
    pub entity: MorphTo<InteractionEntity>,
    #[belongs_to]
    pub node: BelongsTo<Option<ContentNode>>,
}

impl Note {
    /// Notes that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Note::deleted_at.is_null()
    }
}

/// Only the note's author may change or remove it.
pub struct NotePolicy;

#[policy]
impl NotePolicy {
    fn before(user: &User) -> Option<bool> {
        user.is_super_admin().then_some(true)
    }

    pub fn update(user: &User, note: &Note) -> bool {
        user.id == note.user_id
    }

    pub fn delete(user: &User, note: &Note) -> bool {
        user.id == note.user_id
    }
}

#[factory(Note)]
pub struct NoteFactory;

impl NoteFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Note> {
        create!(Note {
            content: fake.sentence(),
            user: User::factory(),
            entity: Book::factory(),
        })
    }

    pub fn written_by(self, user: &User) -> Self {
        let user = user.clone();

        self.state(move |note, _| note.user(&user))
    }

    pub fn on_book(self, book: &Book) -> Self {
        let book = book.clone();

        self.state(move |note, _| note.entity(&book))
    }

    pub fn private(self) -> Self {
        self.state(|note, _| note.is_private(true))
    }

    pub fn public(self) -> Self {
        self.state(|note, _| note.is_private(false))
    }

    pub fn colored(self, color: NoteHighlightColor) -> Self {
        self.state(move |note, _| note.highlight_color(color))
    }

    pub fn with_content(self, content: &str) -> Self {
        let content = content.to_owned();

        self.state(move |note, _| note.content(content.clone()))
    }
}
