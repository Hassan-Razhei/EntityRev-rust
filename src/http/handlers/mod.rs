pub mod activities;
pub mod audios;
pub mod auth;
pub mod author_bulk_deletions;
pub mod author_force_deletions;
pub mod author_restorations;
pub mod authors;
pub mod booker_bulk_deletions;
pub mod bookers;
pub mod books;
pub mod categories;
pub mod category_bulk_deletions;
pub mod collections;
pub mod comments;
pub mod dashboard;
pub mod deletions;
pub mod language_bulk_deletions;
pub mod languages;
pub mod manuscript_viewers;
pub mod manuscripts;
pub mod media;
pub mod notes;
pub mod options;
pub mod publisher_bulk_deletions;
pub mod publishers;
pub mod reader;
pub mod search;
pub mod series;
pub mod series_bulk_deletions;
pub mod shelf_bulk_deletions;
pub mod shelves;
pub mod studio;
pub mod system;
pub mod tag_bulk_deletions;
pub mod tags;
pub mod topic_bulk_deletions;
pub mod topics;
pub mod uploads;
pub mod videos;

use laravel::prelude::*;

const COCKPIT_PATH: &str = "/superadmin/dashboard";
const COCKPIT_RETURN_HEADER: &str = "x-cockpit-return-to";
const COCKPIT_RETURN_MAX_LEN: usize = 2048;

/// Send a successful action back to the cockpit it was started from, when the
/// request carries a safe internal cockpit URL. Otherwise keep the normal redirect.
pub fn redirect_to_origin(request: &Request, fallback: Redirect) -> Redirect {
    match cockpit_return_target(request) {
        Some(target) => Redirect::to(target),
        None => fallback,
    }
}

fn cockpit_return_target(request: &Request) -> Option<&str> {
    let target = request.header(COCKPIT_RETURN_HEADER)?;

    if target.len() > COCKPIT_RETURN_MAX_LEN || !target.starts_with(COCKPIT_PATH) {
        return None;
    }

    match target.as_bytes().get(COCKPIT_PATH.len()) {
        None | Some(b'?') | Some(b'#') => {}
        Some(_) => return None,
    }

    if !target
        .bytes()
        .all(|byte| (0x21..=0x7e).contains(&byte) && byte != b'\\' && byte != b'"')
    {
        return None;
    }

    Some(target)
}
