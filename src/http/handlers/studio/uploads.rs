use laravel::auth::Authenticated;
use laravel::http::UploadedFile;
use laravel::prelude::*;
use laravel::storage;
use laravel::validation::Valid;
use serde::Serialize;

use crate::models::{User, UserPolicy};

/// An editor attachment, limited to the types the studio can display or embed.
#[laravel::input]
#[validate(authorize(UserPolicy::transcribe_in_studio))]
pub struct UploadAttachment {
    #[validate(
        required,
        file,
        max_kilobytes(10240),
        extensions("jpg", "jpeg", "png", "webp", "gif", "pdf", "docx")
    )]
    pub file: UploadedFile,
}

/// Where the stored attachment lives, for the editor to embed.
#[derive(Serialize)]
pub struct StoredAttachment {
    pub url: String,
    pub path: String,
    pub mime: Option<String>,
    pub size: u64,
    pub name: String,
}

pub async fn store(
    user: Authenticated<User>,
    Valid(input): Valid<UploadAttachment>,
) -> laravel::Result<Json<StoredAttachment>> {
    let path = input.file.store(format!("uploads/{}", user.id)).disk("public").await?;
    let url = storage::disk("public")?.url(&path).await?;

    Ok(Json(StoredAttachment {
        url,
        path,
        mime: input.file.content_type().map(str::to_owned),
        size: input.file.size(),
        name: input.file.client_name().to_owned(),
    }))
}
