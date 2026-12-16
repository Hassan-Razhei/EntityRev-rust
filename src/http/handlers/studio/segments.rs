use laravel::prelude::*;
use laravel::str::Uuid;
use serde_json::json;

use crate::actions::studio::segments;
use crate::models::StudioEntityType;

#[laravel::input]
#[validate(authenticated)]
pub struct NewSegment {
    pub entity_id: Uuid,
    pub entity_type: StudioEntityType,
    #[validate(required, max_length(255))]
    pub title: String,
    #[validate(min_value(0.0))]
    pub start_time: Option<f64>,
    #[validate(min_value(0.0))]
    pub end_time: Option<f64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateSegment {
    pub entity_id: Uuid,
    pub entity_type: StudioEntityType,
    #[validate(max_length(255))]
    pub title: Option<String>,
    #[validate(min_value(0.0))]
    pub start_time: Option<f64>,
    #[validate(min_value(0.0))]
    pub end_time: Option<f64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct DeleteSegment {
    pub entity_id: Uuid,
    pub entity_type: StudioEntityType,
}

/// Create a transcription segment for a media entity.
pub async fn store(Valid(input): Valid<NewSegment>) -> laravel::Result<Response> {
    let segment = segments::create_segment(
        input.entity_type,
        input.entity_id,
        &input.title,
        input.start_time,
        input.end_time,
    )
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "message": "تم إنشاء المقطع بنجاح",
            "segment": segment,
        })),
    )
        .into_response())
}

/// Rename a segment or move its start.
pub async fn update(Params(id): Params<String>, Valid(input): Valid<UpdateSegment>) -> laravel::Result<Response> {
    let id = segment_id(&id)?;
    let segment = segments::update_segment(
        id,
        input.entity_type,
        input.entity_id,
        input.title.as_deref(),
        input.start_time,
        input.end_time,
    )
    .await?;

    Ok(Json(json!({
        "message": "تم تحديث المقطع بنجاح",
        "segment": segment,
    }))
    .into_response())
}

/// Soft-delete a segment.
pub async fn destroy(Params(id): Params<String>, Valid(input): Valid<DeleteSegment>) -> laravel::Result<Response> {
    let id = segment_id(&id)?;
    segments::destroy_segment(id, input.entity_type, input.entity_id).await?;

    Ok(Json(json!({
        "message": "تم حذف المقطع بنجاح",
    }))
    .into_response())
}

fn segment_id(id: &str) -> laravel::Result<Uuid> {
    match id.parse::<Uuid>() {
        Ok(id) => Ok(id),
        Err(_) => laravel::abort!(404, "المقطع المطلوب غير موجود."),
    }
}
