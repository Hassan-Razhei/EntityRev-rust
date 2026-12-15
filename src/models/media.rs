use laravel::Enum;
use serde::{Deserialize, Serialize};

/// The editorial status shared by audio and video records.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum MediaStatus {
    #[default]
    Draft,
    Transcribed,
    Verified,
    Revised,
    Curriculum,
    Published,
}

impl MediaStatus {
    /// Every status, in the order the check constraint lists them.
    pub const ALL: [Self; 6] = [
        Self::Draft,
        Self::Transcribed,
        Self::Verified,
        Self::Revised,
        Self::Curriculum,
        Self::Published,
    ];

    /// The status's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Draft => "مسودة",
            Self::Transcribed => "مفرّغ",
            Self::Verified => "موثّق",
            Self::Revised => "مراجع",
            Self::Curriculum => "منهجي",
            Self::Published => "منشور",
        }
    }
}

/// Where an audio or video record stands in the transcription pipeline.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum TranscriptionStatus {
    #[default]
    NotStarted,
    InProgress,
    Reviewed,
    Final,
}

impl TranscriptionStatus {
    pub const ALL: [Self; 4] = [Self::NotStarted, Self::InProgress, Self::Reviewed, Self::Final];

    pub const fn label(self) -> &'static str {
        match self {
            Self::NotStarted => "لم يبدأ",
            Self::InProgress => "قيد التفريغ",
            Self::Reviewed => "مراجع",
            Self::Final => "نهائي",
        }
    }
}
