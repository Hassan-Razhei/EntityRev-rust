use laravel::Enum;
use laravel::model::{Faker, HasMany, IntoCreate, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::Version;

/// The writing direction of a language, matching the table's check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "lowercase")]
pub enum LanguageDirection {
    #[default]
    Rtl,
    Ltr,
}

impl LanguageDirection {
    /// Every direction, in the order the check constraint lists them.
    pub const ALL: [Self; 2] = [Self::Rtl, Self::Ltr];

    /// The direction's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Rtl => "من اليمين إلى اليسار",
            Self::Ltr => "من اليسار إلى اليمين",
        }
    }
}

/// A language of the archive's works.
///
/// The table carries `created_at` only, so the model declares no `updated_at`.
#[model]
pub struct Language {
    pub id: Uuid,
    pub code: String,
    pub name_arabic: String,
    pub name_native: String,
    #[default]
    pub direction: LanguageDirection,
    #[default]
    pub is_active: bool,
    pub created_at: Timestamp,

    #[has_many]
    pub versions: HasMany<Version>,
}

#[factory(Language)]
pub struct LanguageFactory;

impl LanguageFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Language> {
        let code = fake.unique().alphanumeric(3).to_lowercase();

        create!(Language {
            code: code.clone(),
            name_arabic: fake.sentence(),
            name_native: fake.sentence(),
            direction: LanguageDirection::Rtl,
            is_active: true,
        })
    }

    pub fn coded(self, code: &str) -> Self {
        let code = code.to_owned();

        self.state(move |language, _| language.code(code.clone()))
    }

    pub fn named(self, name: &str) -> Self {
        let name = name.to_owned();

        self.state(move |language, _| language.name_arabic(name.clone()).name_native(name.clone()))
    }
}
