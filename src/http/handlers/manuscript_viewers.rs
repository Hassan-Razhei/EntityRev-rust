use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use serde::{Deserialize, Serialize};

use crate::actions::studio::editor::{StudioEntity, find_node, nodes_for};
use crate::http::handlers::manuscripts::ensure_visible;
use crate::models::{ContentNode, Manuscript, User};

/// Extra route parameters beside the bound manuscript.
#[derive(Deserialize)]
pub struct ViewerParams {
    child_id: Option<String>,
}

/// One page of a manuscript, ready for the Manuscripter.
#[derive(Serialize)]
struct ViewerPage {
    id: Uuid,
    slug: String,
    title: String,
    order: i32,
    page_number: Option<i32>,
    folio_number: Option<i32>,
    image_url: Option<String>,
}

/// A manuscript and its ordered pages, as the Manuscripter consumes them.
#[derive(Serialize)]
struct ViewerManuscript {
    id: Uuid,
    title: String,
    slug: String,
    code: Option<String>,
    catalog_number: Option<String>,
    cover_path: Option<String>,
    file_path: Option<String>,
    children: Vec<ViewerPage>,
}

impl ViewerManuscript {
    fn new(manuscript: &Manuscript, nodes: &[ContentNode]) -> Self {
        Self {
            id: manuscript.id,
            title: manuscript.title.clone(),
            slug: manuscript.slug.clone(),
            code: manuscript.code.clone(),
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

/// The immersive manuscript viewer, with its pages and same-code sibling copies.
pub async fn show(
    Authenticated(user): Authenticated<User>,
    manuscript: Manuscript,
    Params(params): Params<ViewerParams>,
) -> laravel::Result<Page> {
    ensure_visible(&manuscript)?;
    if manuscript.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذه المخطوطة مقيّدة الوصول.");
    }

    let nodes = nodes_for(&StudioEntity::Manuscript(manuscript.clone())).await?;
    let active_child_id = match params.child_id.as_deref() {
        Some(identifier) => match find_node(&nodes, identifier) {
            Some(node) => Some(node.id),
            None => laravel::abort!(404, "صفحة المخطوطة غير موجودة."),
        },
        None => None,
    };

    let mut siblings = Vec::new();
    if let Some(code) = manuscript.code.as_deref() {
        let mut query = Manuscript::query()
            .filter(Manuscript::is_visible() & Manuscript::id.ne(manuscript.id) & Manuscript::code.eq(code));
        if !user.can_view_restricted() {
            query = query.filter(Manuscript::is_restricted.eq(false));
        }

        for sibling in query.order_by(Manuscript::title).order_by(Manuscript::id).get().await? {
            let sibling_nodes = nodes_for(&StudioEntity::Manuscript(sibling.clone())).await?;
            siblings.push(ViewerManuscript::new(&sibling, &sibling_nodes));
        }
    }

    Ok(inertia::render(
        "Manuscripts/Viewer",
        props! {
            manuscript => ViewerManuscript::new(&manuscript, &nodes),
            siblings,
            active_child_id,
        },
    ))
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
