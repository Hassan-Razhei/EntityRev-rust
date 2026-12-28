pub mod book_contents;
pub mod editor;
pub mod locks;
pub mod nodes;
pub mod responses;
pub mod segments;
pub mod uploads;

use laravel::auth::Authenticated;
use laravel::prelude::*;

use crate::actions::studio::editor::{ensure_entity_readable, find_node, nodes_for, resolve_entity};
use crate::models::{Book, StudioEntityType, User};

/// Return to the last studio position, or open the first available book.
pub async fn resume(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    if let (Some(type_value), Some(slug)) = (user.last_studio_type.as_deref(), user.last_studio_slug.as_deref())
        && let Some(entity_type) = StudioEntityType::from_value(type_value)
        && let Some(entity) = resolve_entity(entity_type, slug).await?
        && ensure_entity_readable(&entity, &user).is_ok()
    {
        let nodes = nodes_for(&entity).await?;
        let child_id = user
            .last_studio_child_id
            .as_deref()
            .filter(|id| find_node(&nodes, id).is_some());
        let mut url = format!("/studio/{type_value}/{slug}");
        if let Some(child_id) = child_id {
            url.push('/');
            url.push_str(child_id);
        }

        return Ok(Redirect::to(&url));
    }

    let mut books = Book::query().filter(Book::is_visible());
    if !user.can_view_restricted() {
        books = books.filter(Book::is_restricted.eq(false));
    }
    if let Some(book) = books.first().await? {
        return Ok(Redirect::to(format!("/studio/book/{}", book.slug)));
    }

    Ok(Redirect::to("/dashboard"))
}
