use laravel::Enum;
use laravel::db::Condition;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::numeric::Decimal;
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

/// The kind of archive entity a content tree belongs to.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum StudioEntityType {
    #[default]
    Book,
    Manuscript,
    Audio,
    Video,
}

impl StudioEntityType {
    /// Every entity type, in the order the schema's check constraint lists them.
    pub const ALL: [Self; 4] = [Self::Book, Self::Manuscript, Self::Audio, Self::Video];

    /// The type's stored value, such as `book`.
    pub const fn value(self) -> &'static str {
        match self {
            Self::Book => "book",
            Self::Manuscript => "manuscript",
            Self::Audio => "audio",
            Self::Video => "video",
        }
    }

    /// The type's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Book => "كتاب",
            Self::Manuscript => "مخطوطة",
            Self::Audio => "صوتي",
            Self::Video => "مرئي",
        }
    }

    /// Parse a stored value, rejecting anything outside the four entity types.
    pub fn from_value(value: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|entity| entity.value() == value)
    }

    /// Whether the entity is a media recording with a duration.
    pub const fn is_media(self) -> bool {
        matches!(self, Self::Audio | Self::Video)
    }

    /// The content node types the schema allows for this entity.
    pub const fn allowed_node_types(self) -> &'static [ContentNodeKind] {
        match self {
            Self::Book => &[
                ContentNodeKind::SubBook,
                ContentNodeKind::Volume,
                ContentNodeKind::Part,
                ContentNodeKind::Bab,
                ContentNodeKind::Chapter,
            ],
            Self::Manuscript => &[ContentNodeKind::Folio, ContentNodeKind::Page],
            Self::Audio => &[ContentNodeKind::Segment],
            Self::Video => &[ContentNodeKind::Segment, ContentNodeKind::Scene],
        }
    }

    /// The primary node type created for this entity when none is chosen.
    pub const fn default_node_type(self) -> ContentNodeKind {
        match self {
            Self::Book => ContentNodeKind::Chapter,
            Self::Manuscript => ContentNodeKind::Page,
            Self::Audio => ContentNodeKind::Segment,
            Self::Video => ContentNodeKind::Scene,
        }
    }
}

/// The types of rows `content_nodes` may hold, matching its check constraint.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "kebab-case")]
pub enum ContentNodeKind {
    SubBook,
    Volume,
    Part,
    Bab,
    Chapter,
    Folio,
    Page,
    Segment,
    Scene,
}

impl ContentNodeKind {
    /// The kind's stored value, such as `sub-book`.
    pub const fn value(self) -> &'static str {
        match self {
            Self::SubBook => "sub-book",
            Self::Volume => "volume",
            Self::Part => "part",
            Self::Bab => "bab",
            Self::Chapter => "chapter",
            Self::Folio => "folio",
            Self::Page => "page",
            Self::Segment => "segment",
            Self::Scene => "scene",
        }
    }

    /// The kind's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::SubBook => "كتاب فرعي",
            Self::Volume => "مجلد",
            Self::Part => "جزء",
            Self::Bab => "باب",
            Self::Chapter => "فصل",
            Self::Folio => "ورقة",
            Self::Page => "صفحة",
            Self::Segment => "مقطع",
            Self::Scene => "مشهد",
        }
    }

    /// The heading level the kind renders at in the aggregated transcript.
    pub const fn heading_level(self) -> u8 {
        match self {
            Self::SubBook => 1,
            Self::Volume | Self::Part => 2,
            Self::Bab => 3,
            Self::Chapter | Self::Folio | Self::Page | Self::Segment | Self::Scene => 4,
        }
    }

    /// How the kind behaves inside the full-view visual map.
    pub const fn visual_behavior(self) -> &'static str {
        match self {
            Self::SubBook | Self::Volume | Self::Part | Self::Bab | Self::Chapter => "container",
            Self::Folio | Self::Page | Self::Segment | Self::Scene => "marker",
        }
    }
}

/// Where a content node stands in the transcription pipeline, matching its check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ContentTranscriptionStatus {
    #[default]
    Draft,
    InProgress,
    Transcribed,
    Verified,
    Published,
}

impl ContentTranscriptionStatus {
    pub const ALL: [Self; 5] = [
        Self::Draft,
        Self::InProgress,
        Self::Transcribed,
        Self::Verified,
        Self::Published,
    ];

    pub const fn label(self) -> &'static str {
        match self {
            Self::Draft => "مسودة",
            Self::InProgress => "قيد التفريغ",
            Self::Transcribed => "مفرّغ",
            Self::Verified => "موثّق",
            Self::Published => "منشور",
        }
    }
}

/// One row of an entity's content tree.
///
/// `path`, `depth` and `is_leaf` are maintained by database triggers, so `path` has no Rust
/// field and the other two may be omitted when creating a node.
#[model]
pub struct ContentNode {
    pub id: Uuid,
    pub canonical_urn: Option<String>,
    pub entity_type: StudioEntityType,
    pub entity_id: Uuid,
    pub parent_id: Option<Uuid>,
    #[default]
    pub depth: i32,
    #[default]
    pub is_leaf: bool,
    #[column("type")]
    pub node_type: ContentNodeKind,
    pub title: String,
    pub slug: String,
    #[default]
    pub order: i32,
    pub folio_number: Option<i32>,
    pub folio_side: Option<String>,
    pub page_number: Option<i32>,
    pub start_ms: Option<i64>,
    pub end_ms: Option<i64>,
    #[default]
    pub word_count: i32,
    #[default]
    pub char_count: i32,
    #[default]
    pub reading_time_minutes: Decimal,
    pub content_hash: Option<String>,
    pub content_html: Option<String>,
    pub plain_text: Option<String>,
    pub content_json: Option<serde_json::Value>,
    #[default]
    pub metadata: serde_json::Value,
    #[default]
    pub transcription_status: ContentTranscriptionStatus,
    #[default]
    pub is_manually_edited: bool,
    pub last_editor_id: Option<Uuid>,
    pub confidence_score: Option<Decimal>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,
}

impl ContentNode {
    /// Nodes that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        ContentNode::deleted_at.is_null()
    }

    /// The node's HTML, falling back to its plain text.
    pub fn content(&self) -> &str {
        self.content_html
            .as_deref()
            .or(self.plain_text.as_deref())
            .unwrap_or_default()
    }

    /// A slug for `title` that no node of this entity is using yet.
    pub async fn unique_slug(entity_id: Uuid, title: &str) -> laravel::Result<String> {
        let base = if title.slug().is_empty() {
            "node".to_owned()
        } else {
            title.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while ContentNode::query()
            .filter(ContentNode::entity_id.eq(entity_id) & ContentNode::slug.eq(&slug))
            .exists()
            .await?
        {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(ContentNode)]
pub struct ContentNodeFactory;

impl ContentNodeFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<ContentNode> {
        create!(ContentNode {
            entity_type: StudioEntityType::Book,
            entity_id: fake.uuid(),
            node_type: ContentNodeKind::Chapter,
            title: fake.sentence(),
            slug: fake.unique().slug(),
        })
    }

    pub fn for_entity(self, entity_type: StudioEntityType, entity_id: Uuid) -> Self {
        self.state(move |node, _| {
            node.entity_type(entity_type)
                .entity_id(entity_id)
                .node_type(entity_type.default_node_type())
        })
    }

    pub fn titled(self, title: &str) -> Self {
        let title = title.to_owned();

        self.state(move |node, _| node.title(&title))
    }

    pub fn ordered(self, order: i32) -> Self {
        self.state(move |node, _| node.order(order))
    }

    pub fn with_time(self, start_ms: i64, end_ms: i64) -> Self {
        self.state(move |node, _| node.start_ms(start_ms).end_ms(end_ms))
    }
}
