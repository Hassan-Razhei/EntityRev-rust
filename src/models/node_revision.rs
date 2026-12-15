use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::ContentNode;

/// A milestone snapshot of one content node, kept in `node_revisions`.
///
/// `version_number` is assigned by the table's trigger when omitted.
#[model]
pub struct NodeRevision {
    pub id: Uuid,
    #[default]
    pub node_type: String,
    pub node_id: Uuid,
    #[default]
    pub version_number: i32,
    pub content_hash: String,
    pub title: String,
    pub content_html: Option<String>,
    pub content_json: Option<serde_json::Value>,
    pub plain_text: Option<String>,
    #[default]
    pub word_count: i32,
    #[default]
    pub char_count: i32,
    pub change_summary: Option<String>,
    pub reason: Option<String>,
    pub created_by: Option<Uuid>,
    pub created_at: Timestamp,
}

#[factory(NodeRevision)]
pub struct NodeRevisionFactory;

impl NodeRevisionFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<NodeRevision> {
        create!(NodeRevision {
            node_id: fake.uuid(),
            content_hash: fake.alphanumeric(64),
            title: fake.sentence(),
        })
    }

    pub fn for_node(self, node: &ContentNode) -> Self {
        let node_id = node.id;

        self.state(move |revision, _| revision.node_id(node_id))
    }
}
