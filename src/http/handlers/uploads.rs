use laravel::http::UploadedFile;
use laravel::prelude::*;
use laravel::storage;
use laravel::validation::Valid;
use serde::Serialize;

use crate::models::UserPolicy;

/// Where a stored entity asset lives on the public disk.
#[derive(Serialize)]
pub struct StoredUpload {
    pub url: String,
    pub path: String,
    pub mime: Option<String>,
    pub size: u64,
    pub name: String,
}

#[laravel::input]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct ImageUpload {
    #[validate(required, file, image, max_kilobytes(2048))]
    pub file: UploadedFile,
}

#[laravel::input]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct PdfUpload {
    #[validate(required, file, mimes("pdf"), max_kilobytes(51200))]
    pub file: UploadedFile,
}

#[laravel::input]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct AudioUpload {
    #[validate(required, file, mimes("mp3", "wav"), max_kilobytes(51200))]
    pub file: UploadedFile,
}

#[laravel::input]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct VideoUpload {
    #[validate(required, file, mimes("mp4", "mov", "avi"), max_kilobytes(102400))]
    pub file: UploadedFile,
}

pub async fn cover(Valid(input): Valid<ImageUpload>) -> laravel::Result<Json<StoredUpload>> {
    store_upload(input.file, "covers").await.map(Json)
}

pub async fn logo(Valid(input): Valid<ImageUpload>) -> laravel::Result<Json<StoredUpload>> {
    store_upload(input.file, "logos").await.map(Json)
}

pub async fn thumbnail(Valid(input): Valid<ImageUpload>) -> laravel::Result<Json<StoredUpload>> {
    store_upload(input.file, "thumbs").await.map(Json)
}

pub async fn book(Valid(input): Valid<PdfUpload>) -> laravel::Result<Json<StoredUpload>> {
    store_upload(input.file, "books").await.map(Json)
}

pub async fn manuscript(Valid(input): Valid<PdfUpload>) -> laravel::Result<Json<StoredUpload>> {
    store_upload(input.file, "manuscripts").await.map(Json)
}

pub async fn audio(Valid(input): Valid<AudioUpload>) -> laravel::Result<Json<StoredUpload>> {
    store_upload(input.file, "audio").await.map(Json)
}

pub async fn video(Valid(input): Valid<VideoUpload>) -> laravel::Result<Json<StoredUpload>> {
    store_upload(input.file, "videos").await.map(Json)
}

async fn store_upload(file: UploadedFile, directory: &'static str) -> laravel::Result<StoredUpload> {
    let path = file.store(directory).disk("public").await?;
    let url = storage::disk("public")?.url(&path).await?;

    Ok(StoredUpload {
        url,
        path,
        mime: file.content_type().map(str::to_owned),
        size: file.size(),
        name: file.client_name().to_owned(),
    })
}
