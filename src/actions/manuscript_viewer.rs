use laravel::str::Uuid;
use serde::Serialize;

use crate::actions::studio::editor::{StudioEntity, nodes_for};
use crate::models::{ContentNode, Manuscript};

/// One page of a manuscript, ready for the Manuscripter.
#[derive(Serialize)]
pub struct ViewerPage {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub order: i32,
    pub page_number: Option<i32>,
    pub folio_number: Option<i32>,
    pub image_url: Option<String>,
}

/// A manuscript and its ordered pages, as the Manuscripter consumes them.
#[derive(Serialize)]
pub struct ViewerManuscript {
    pub id: Uuid,
    pub title: String,
    pub original_title: Option<String>,
    pub slug: String,
    pub work_code: Option<String>,
    pub copy_symbol: Option<String>,
    pub catalog_number: Option<String>,
    pub cover_path: Option<String>,
    pub file_path: Option<String>,
    pub children: Vec<ViewerPage>,
}

impl ViewerManuscript {
    pub fn new(manuscript: &Manuscript, nodes: &[ContentNode]) -> Self {
        Self {
            id: manuscript.id,
            title: manuscript.title.clone(),
            original_title: manuscript.original_title.clone(),
            slug: manuscript.slug.clone(),
            work_code: manuscript.work_code.clone(),
            copy_symbol: manuscript.copy_symbol.clone(),
            catalog_number: manuscript.catalog_number.clone(),
            cover_path: manuscript.cover_path.clone(),
            file_path: manuscript.file_path.clone(),
            children: nodes
                .iter()
                .map(|node| ViewerPage {
                    id: node.id,
                    slug: node.slug.clone(),
                    title: node.title.clone(),
                    order: node.order,
                    page_number: node.page_number,
                    folio_number: node.folio_number,
                    image_url: page_image(node, manuscript),
                })
                .collect(),
        }
    }
}

/// Other visible manuscripts sharing this manuscript's work code, each with its pages.
pub async fn siblings_for(
    manuscript: &Manuscript,
    can_view_restricted: bool,
) -> laravel::Result<Vec<ViewerManuscript>> {
    let Some(work_code) = manuscript.work_code.as_deref() else {
        return Ok(Vec::new());
    };

    let mut query = Manuscript::query()
        .filter(Manuscript::is_visible() & Manuscript::id.ne(manuscript.id) & Manuscript::work_code.eq(work_code));
    if !can_view_restricted {
        query = query.filter(Manuscript::is_restricted.eq(false));
    }

    let mut siblings = Vec::new();
    for sibling in query.order_by(Manuscript::title).order_by(Manuscript::id).get().await? {
        let nodes = nodes_for(&StudioEntity::Manuscript(sibling.clone())).await?;
        siblings.push(ViewerManuscript::new(&sibling, &nodes));
    }

    Ok(siblings)
}

/// The page's image, preferring its own metadata over the manuscript cover or file.
fn page_image(node: &ContentNode, manuscript: &Manuscript) -> Option<String> {
    node.metadata
        .get("image_url")
        .and_then(serde_json::Value::as_str)
        .and_then(streamed_image)
        .or_else(|| manuscript.cover_path.as_deref().and_then(streamed_image))
        .or_else(|| manuscript.file_path.as_deref().and_then(streamed_image))
}

/// Keep absolute URLs as they are and serve local paths through the media route.
fn streamed_image(raw: &str) -> Option<String> {
    let raw = raw.trim();
    if raw.is_empty() {
        return None;
    }

    if raw.starts_with("http://")
        || raw.starts_with("https://")
        || raw.starts_with('/')
        || raw.starts_with("blob:")
        || raw.starts_with("data:")
    {
        Some(raw.to_owned())
    } else {
        Some(format!("/stream/image/{raw}"))
    }
}
