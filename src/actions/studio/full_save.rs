use std::collections::HashMap;

use laravel::db;
use laravel::str::Uuid;

use crate::actions::studio::editor::{SaveFailure, SaveMode, SavePayload, StudioEntity, save_node};
use crate::actions::studio::locks::{LockConflict, LockFailure, assert_document_lock};
use crate::models::{ContentNode, NodeRevision};

/// The per-segment data the editor sends alongside the full document.
#[derive(Clone, Debug, Default)]
pub struct SegmentPayload {
    pub id: Uuid,
    pub title: Option<String>,
    pub json: Option<serde_json::Value>,
    pub footnotes: Option<serde_json::Value>,
}

/// The body of a full-view save.
#[derive(Clone, Debug, Default)]
pub struct FullSavePayload {
    pub html: Option<String>,
    pub json_content: Option<serde_json::Value>,
    pub footnotes: Option<serde_json::Value>,
    pub segments: Vec<SegmentPayload>,
    pub lock_token: Option<String>,
    pub lock_node_id: Option<Uuid>,
    pub document_lock_token: String,
    pub base_content_hashes: HashMap<String, Option<String>>,
    pub save_mode: SaveMode,
}

/// What a successful full save changed.
pub struct FullSaveResult {
    pub updated_count: usize,
    pub revisions: Vec<NodeRevision>,
}

/// A refused full save, mapped to a JSON response by the handler.
pub enum FullSaveFailure {
    Lock(LockConflict),
    Rejected {
        status: u16,
        message: String,
        code: &'static str,
        stale_nodes: Vec<Uuid>,
    },
    Error(laravel::Error),
}

impl FullSaveFailure {
    fn rejected(status: u16, message: &str, code: &'static str) -> Self {
        Self::Rejected {
            status,
            message: message.to_owned(),
            code,
            stale_nodes: Vec::new(),
        }
    }
}

#[derive(Clone, Debug)]
struct SaveRejection {
    status: u16,
    message: String,
    code: &'static str,
    stale_nodes: Vec<Uuid>,
}

impl std::fmt::Display for SaveRejection {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.message)
    }
}

impl std::error::Error for SaveRejection {}

fn stale_child_ids(children: &[ContentNode], base_hashes: &HashMap<String, Option<String>>) -> Vec<Uuid> {
    children
        .iter()
        .filter(|child| {
            let expected = base_hashes.get(&child.id.to_string()).and_then(|hash| hash.as_deref());

            expected.is_some_and(|expected| !expected.is_empty() && child.content_hash.as_deref() != Some(expected))
        })
        .map(|child| child.id)
        .collect()
}

fn stale_rejection(stale_nodes: Vec<Uuid>) -> SaveRejection {
    SaveRejection {
        status: 409,
        message: "تم تعديل المحتوى من جلسة أخرى. أعد تحميل الصفحة قبل الحفظ.".to_owned(),
        code: "stale_content",
        stale_nodes,
    }
}

/// Split a full document back into its nodes and save each changed node.
///
/// The document lock is asserted for the whole rewrite, stale hashes are refused, and a node lock
/// applies only to the focused node, exactly like the PHP reference.
pub async fn save_full(
    entity: &StudioEntity,
    children: &[ContentNode],
    payload: FullSavePayload,
    user_id: Uuid,
) -> Result<FullSaveResult, FullSaveFailure> {
    let html = payload.html.clone().unwrap_or_default();
    if html.trim().is_empty() {
        return Err(FullSaveFailure::rejected(422, "المحتوى مطلوب.", "content_required"));
    }

    if payload.lock_token.is_some() && payload.lock_node_id.is_none() {
        return Err(FullSaveFailure::rejected(
            422,
            "lock_node_id مطلوب عند تمرير lock_token في حفظ العرض الكامل.",
            "lock_node_required",
        ));
    }

    if let (Some(_), Some(lock_node_id)) = (&payload.lock_token, payload.lock_node_id)
        && !children.iter().any(|child| child.id == lock_node_id)
    {
        return Err(FullSaveFailure::rejected(
            422,
            "lock_node_id لا يطابق أي عقدة تابعة لهذا الأصل.",
            "lock_node_mismatch",
        ));
    }

    let stale_nodes = stale_child_ids(children, &payload.base_content_hashes);
    if !stale_nodes.is_empty() {
        return Err(FullSaveFailure::Rejected {
            status: 409,
            message: "تم تعديل المحتوى من جلسة أخرى. أعد تحميل الصفحة قبل الحفظ.".to_owned(),
            code: "stale_content",
            stale_nodes,
        });
    }

    let mut frontend: HashMap<Uuid, SegmentPayload> = HashMap::new();
    for segment in payload.segments.clone() {
        frontend.insert(segment.id, segment);
    }

    let markers = parse_markers(&html);
    if markers.is_empty() && children.len() > 1 {
        return Err(FullSaveFailure::rejected(
            422,
            "تعذر العثور على علامات المقاطع في المحتوى. أعد تحميل الصفحة وحاول مرة أخرى.",
            "no_segments",
        ));
    }

    let mut html_map: HashMap<Uuid, Marker> = markers.into_iter().map(|marker| (marker.id, marker)).collect();

    if html_map.is_empty() && children.len() == 1 {
        let child = &children[0];
        html_map.insert(
            child.id,
            Marker {
                id: child.id,
                title: None,
                content: html.clone(),
            },
        );

        if let Some(serde_json::Value::Object(document)) = &payload.json_content
            && let Some(content) = document.get("content")
        {
            frontend.entry(child.id).or_default().json = Some(content.clone());
        }

        if let Some(footnotes) = payload.footnotes.clone() {
            frontend.entry(child.id).or_default().footnotes = Some(footnotes);
        }
    }

    let entity_type = entity.entity_type();
    let entity_id = entity.id();
    let document_lock_token = payload.document_lock_token.clone();
    let lock_token = payload.lock_token.clone();
    let lock_node_id = payload.lock_node_id;
    let save_mode = payload.save_mode;
    let base_content_hashes = payload.base_content_hashes.clone();

    let result = db::transaction(async |_| {
        match assert_document_lock(entity_type, entity_id, user_id, &document_lock_token).await {
            Ok(()) => {}
            Err(LockFailure::Conflict(conflict)) => return Err(laravel::Error::new(423, conflict)),
            Err(LockFailure::Error(error)) => return Err(error),
        }

        // Re-read and lock the rows inside the save transaction so a concurrent node save cannot
        // slip between the stale-hash check and the writes.
        let mut fresh_children = Vec::with_capacity(children.len());
        for child in children {
            let Some(fresh) = ContentNode::query()
                .filter(ContentNode::is_visible() & ContentNode::id.eq(child.id))
                .lock_for_update()
                .first()
                .await?
            else {
                return Err(laravel::Error::new(409, stale_rejection(vec![child.id])));
            };
            fresh_children.push(fresh);
        }

        let stale_nodes = stale_child_ids(&fresh_children, &base_content_hashes);
        if !stale_nodes.is_empty() {
            return Err(laravel::Error::new(409, stale_rejection(stale_nodes)));
        }

        let mut revisions = Vec::new();
        let mut updated_count = 0;

        for child in &fresh_children {
            let id = child.id;
            let front = frontend.get(&id);
            let marker = html_map.get(&id);

            let title = front
                .and_then(|segment| segment.title.clone())
                .or_else(|| marker.and_then(|marker| marker.title.clone()));
            let content_html = marker.map(|marker| marker.content.clone());
            let content_json = front.and_then(|segment| segment.json.clone());
            let footnotes = front.and_then(|segment| segment.footnotes.clone());

            let title_changed = title.as_deref().is_some_and(|title| title != child.title);
            let has_changes = content_html.is_some() || content_json.is_some() || title_changed;
            if !has_changes {
                continue;
            }

            let node_lock = match (&lock_token, lock_node_id) {
                (Some(token), Some(node_id)) if node_id == id => Some(token.clone()),
                _ => None,
            };

            let save = save_node(
                child.clone(),
                SavePayload {
                    title,
                    content_html,
                    content_json,
                    plain_text: None,
                    footnotes,
                    summary: None,
                },
                node_lock,
                save_mode,
                Some(user_id),
                false,
            )
            .await;

            match save {
                Ok(saved) => {
                    if let Some(revision) = saved.revision {
                        revisions.push(revision);
                    }
                    updated_count += 1;
                }
                Err(SaveFailure::Lock(conflict)) => return Err(laravel::Error::new(423, conflict)),
                Err(SaveFailure::Error(error)) => return Err(error),
            }
        }

        Ok((updated_count, revisions))
    })
    .await;

    let (updated_count, revisions) = match result {
        Ok(result) => result,
        Err(error) => {
            if let Some(conflict) = error.downcast_ref::<LockConflict>() {
                return Err(FullSaveFailure::Lock(conflict.clone()));
            }
            if let Some(rejection) = error.downcast_ref::<SaveRejection>() {
                return Err(FullSaveFailure::Rejected {
                    status: rejection.status,
                    message: rejection.message.clone(),
                    code: rejection.code,
                    stale_nodes: rejection.stale_nodes.clone(),
                });
            }

            return Err(FullSaveFailure::Error(error));
        }
    };

    if updated_count == 0 {
        return Err(FullSaveFailure::rejected(
            422,
            "لم يتم العثور على تغييرات قابلة للحفظ.",
            "no_changes",
        ));
    }

    Ok(FullSaveResult {
        updated_count,
        revisions,
    })
}

/// One structure marker and the content that follows it.
#[derive(Clone, Debug)]
pub struct Marker {
    pub id: Uuid,
    pub title: Option<String>,
    pub content: String,
}

struct Header {
    id: Uuid,
    title: Option<String>,
    start: usize,
    end: usize,
}

/// Find every `structure-marker` heading or paragraph and slice the document between them.
pub fn parse_markers(html: &str) -> Vec<Marker> {
    let lower = html.to_ascii_lowercase();
    let mut headers = Vec::new();
    let mut index = 0;

    while let Some((tag, open_start)) = find_marker_open(&lower, index) {
        let Some(open_end) = lower[open_start..].find('>').map(|offset| open_start + offset + 1) else {
            break;
        };

        let open_tag = &html[open_start..open_end];
        let Some(id) = attribute(open_tag, "data-id").and_then(|value| value.parse::<Uuid>().ok()) else {
            index = open_end;
            continue;
        };

        let closing = format!("</{tag}>");
        let Some(close_start) = lower[open_end..].find(&closing).map(|offset| open_end + offset) else {
            break;
        };
        let close_end = close_start + closing.len();

        headers.push(Header {
            id,
            title: Some(clean_text(&html[open_end..close_start])).filter(|title| !title.is_empty()),
            start: open_start,
            end: close_end,
        });

        index = close_end;
    }

    headers
        .iter()
        .enumerate()
        .map(|(position, header)| {
            let next_start = headers.get(position + 1).map(|next| next.start).unwrap_or(html.len());

            Marker {
                id: header.id,
                title: header.title.clone(),
                content: trim_segment(&html[header.end..next_start]),
            }
        })
        .collect()
}

/// The next opening `<h1>`..`<h6>` or `<p>` tag carrying a structure marker class.
fn find_marker_open(lower: &str, from: usize) -> Option<(&'static str, usize)> {
    const TAGS: [&str; 7] = ["h1", "h2", "h3", "h4", "h5", "h6", "p"];

    let bytes = lower.as_bytes();
    let mut index = from;

    while index + 2 < bytes.len() {
        if bytes[index] == b'<' && bytes[index + 1] != b'/' {
            for tag in TAGS {
                if lower[index + 1..].starts_with(tag) {
                    let after = index + 1 + tag.len();
                    if bytes
                        .get(after)
                        .is_some_and(|byte| *byte == b'>' || byte.is_ascii_whitespace())
                    {
                        let open_end = lower[index..].find('>').map(|offset| index + offset + 1)?;
                        let class = attribute(&lower[index..open_end], "class").unwrap_or_default();
                        if class
                            .split_whitespace()
                            .any(|name| name.starts_with("structure-marker"))
                        {
                            return Some((tag, index));
                        }
                    }
                }
            }
        }
        index += 1;
    }

    None
}

/// The value of the `name` attribute inside an opening tag.
fn attribute<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let mut from = 0;

    while let Some(position) = tag[from..].find(name) {
        let after_name = from + position + name.len();
        let rest = tag[after_name..].trim_start();

        if let Some(value) = rest.strip_prefix('=') {
            let value = value.trim_start();
            let quote = value.chars().next()?;

            if quote == '"' || quote == '\'' {
                let inner = &value[quote.len_utf8()..];
                if let Some(end) = inner.find(quote) {
                    return Some(&inner[..end]);
                }
            }
        }

        from = after_name;
    }

    None
}

fn trim_segment(content: &str) -> String {
    let mut value = content.trim();

    while let Some(rest) = value.strip_prefix("<p><br/></p>") {
        value = rest.trim();
    }
    while let Some(rest) = value.strip_suffix("<p><br/></p>") {
        value = rest.trim();
    }

    value.to_owned()
}

fn clean_text(html: &str) -> String {
    let mut text = String::new();
    let mut in_tag = false;

    for character in html.chars() {
        match character {
            '<' => in_tag = true,
            '>' if in_tag => in_tag = false,
            _ if !in_tag => text.push(character),
            _ => {}
        }
    }

    unescape(&text).split_whitespace().collect::<Vec<_>>().join(" ")
}

fn unescape(text: &str) -> String {
    text.replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
}

#[cfg(test)]
mod tests {
    use super::parse_markers;

    #[test]
    fn markers_split_the_document_into_their_sections() {
        let first = "11111111-1111-1111-1111-111111111111";
        let second = "22222222-2222-2222-2222-222222222222";
        let html = format!(
            "<h2 class=\"structure-marker\" data-id=\"{first}\">الباب الأول</h2>\
             <p>متن أول</p><p><br/></p>\
             <h4 class=\"structure-marker-text\" data-id=\"{second}\">فصل &amp; ثانٍ</h4>\
             <p>متن ثانٍ</p>"
        );

        let markers = parse_markers(&html);

        assert_eq!(markers.len(), 2);
        assert_eq!(markers[0].title.as_deref(), Some("الباب الأول"));
        assert_eq!(markers[0].content, "<p>متن أول</p>");
        assert_eq!(markers[1].title.as_deref(), Some("فصل & ثانٍ"));
        assert_eq!(markers[1].content, "<p>متن ثانٍ</p>");
    }

    #[test]
    fn documents_without_markers_produce_nothing() {
        assert!(parse_markers("<p>نص عادي</p>").is_empty());
    }
}
