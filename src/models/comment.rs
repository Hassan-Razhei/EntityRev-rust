use laravel::Enum;
use laravel::auth::policy;
use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, MorphTo, MorphType, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::relations::InteractionEntity;
use crate::models::{Book, User};

/// The moderation state of a comment, matching the table's check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum CommentStatus {
    Pending,
    #[default]
    Approved,
    Rejected,
    Flagged,
}

impl CommentStatus {
    /// Every status, in the order the check constraint lists them.
    pub const ALL: [Self; 4] = [Self::Pending, Self::Approved, Self::Rejected, Self::Flagged];

    /// The status's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Pending => "قيد المراجعة",
            Self::Approved => "معتمد",
            Self::Rejected => "مرفوض",
            Self::Flagged => "مبلّغ عنه",
        }
    }
}

/// A comment on any content entity, optionally replying to another comment.
#[model]
pub struct Comment {
    pub id: Uuid,
    pub entity_type: MorphType<InteractionEntity>,
    pub entity_id: Uuid,
    pub anchor_id: Option<String>,
    pub user_id: Uuid,
    pub parent_id: Option<Uuid>,
    pub content: String,
    #[default]
    pub status: CommentStatus,
    #[default]
    pub is_internal: bool,
    #[default]
    pub likes_count: i32,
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
    pub parent: BelongsTo<Option<Comment>>,
    #[has_many(foreign_key = "parent_id")]
    pub replies: HasMany<Comment>,
}

impl Comment {
    /// Comments that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Comment::deleted_at.is_null()
    }
}

/// Only the comment's author may change or remove it.
pub struct CommentPolicy;

#[policy]
impl CommentPolicy {
    fn before(user: &User) -> Option<bool> {
        user.is_super_admin().then_some(true)
    }

    pub fn update(user: &User, comment: &Comment) -> bool {
        user.id == comment.user_id
    }

    pub fn delete(user: &User, comment: &Comment) -> bool {
        user.id == comment.user_id
    }
}

#[factory(Comment)]
pub struct CommentFactory;

impl CommentFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Comment> {
        create!(Comment {
            content: fake.sentence(),
            user: User::factory(),
            entity: Book::factory(),
        })
    }

    pub fn written_by(self, user: &User) -> Self {
        let user = user.clone();

        self.state(move |comment, _| comment.user(&user))
    }

    pub fn on_book(self, book: &Book) -> Self {
        let book = book.clone();

        self.state(move |comment, _| comment.entity(&book))
    }

    pub fn with_status(self, status: CommentStatus) -> Self {
        self.state(move |comment, _| comment.status(status))
    }

    pub fn with_content(self, content: &str) -> Self {
        let content = content.to_owned();

        self.state(move |comment, _| comment.content(content.clone()))
    }
}
