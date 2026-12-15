use laravel::config::Section;

/// Where uploaded media (audio, video, book files and covers) lives on disk.
#[derive(Debug, Clone, Section)]
pub struct Media {
    #[env("MEDIA_ROOT", default = "storage/app/public")]
    pub root: String,
}
