use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Deserialize;

use crate::actions::manuscript_viewer::{ViewerManuscript, siblings_for};
use crate::actions::studio::editor::{StudioEntity, find_node, nodes_for};
use crate::http::handlers::manuscripts::ensure_visible;
use crate::models::{Manuscript, User};

/// Extra route parameters beside the bound manuscript.
#[derive(Deserialize)]
pub struct ViewerParams {
    child_id: Option<String>,
}

/// The immersive manuscript viewer, with its pages and same-work-code sibling copies.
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
    let siblings = siblings_for(&manuscript, user.can_view_restricted()).await?;

    Ok(inertia::render(
        "Manuscripts/Viewer",
        props! {
            manuscript => ViewerManuscript::new(&manuscript, &nodes),
            siblings,
            active_child_id,
        },
    ))
}
