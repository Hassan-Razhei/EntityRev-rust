use laravel::db::seeder;
use laravel::model::create;

use crate::models::{Language, LanguageDirection};

struct LanguageSeed {
    code: &'static str,
    arabic: &'static str,
    native: &'static str,
    direction: LanguageDirection,
}

/// The languages the archive catalogs, from the platform's reference table.
const LANGUAGES: &[LanguageSeed] = &[
    LanguageSeed {
        code: "ar",
        arabic: "العربية",
        native: "العربية",
        direction: LanguageDirection::Rtl,
    },
    LanguageSeed {
        code: "en",
        arabic: "الإنجليزية",
        native: "English",
        direction: LanguageDirection::Ltr,
    },
    LanguageSeed {
        code: "fr",
        arabic: "الفرنسية",
        native: "Français",
        direction: LanguageDirection::Ltr,
    },
    LanguageSeed {
        code: "de",
        arabic: "الألمانية",
        native: "Deutsch",
        direction: LanguageDirection::Ltr,
    },
    LanguageSeed {
        code: "es",
        arabic: "الإسبانية",
        native: "Español",
        direction: LanguageDirection::Ltr,
    },
    LanguageSeed {
        code: "it",
        arabic: "الإيطالية",
        native: "Italiano",
        direction: LanguageDirection::Ltr,
    },
    LanguageSeed {
        code: "tr",
        arabic: "التركية",
        native: "Türkçe",
        direction: LanguageDirection::Ltr,
    },
    LanguageSeed {
        code: "fa",
        arabic: "الفارسية",
        native: "فارسی",
        direction: LanguageDirection::Rtl,
    },
    LanguageSeed {
        code: "ur",
        arabic: "الأردية",
        native: "اردو",
        direction: LanguageDirection::Rtl,
    },
    LanguageSeed {
        code: "ku",
        arabic: "الكردية",
        native: "کوردی",
        direction: LanguageDirection::Rtl,
    },
    LanguageSeed {
        code: "he",
        arabic: "العبرية",
        native: "עברית",
        direction: LanguageDirection::Rtl,
    },
    LanguageSeed {
        code: "ms",
        arabic: "الملايوية",
        native: "Bahasa Melayu",
        direction: LanguageDirection::Ltr,
    },
    LanguageSeed {
        code: "id",
        arabic: "الإندونيسية",
        native: "Bahasa Indonesia",
        direction: LanguageDirection::Ltr,
    },
    LanguageSeed {
        code: "ru",
        arabic: "الروسية",
        native: "Русский",
        direction: LanguageDirection::Ltr,
    },
    LanguageSeed {
        code: "zh",
        arabic: "الصينية",
        native: "中文",
        direction: LanguageDirection::Ltr,
    },
];

/// Seed the language reference table, matching rows by their unique code.
#[seeder]
pub async fn languages() -> laravel::Result<()> {
    for seed in LANGUAGES {
        Language::first_or_create(
            Language::code.eq(seed.code),
            create!(Language::factory() {
                code: seed.code,
                name_arabic: seed.arabic,
                name_native: seed.native,
                direction: seed.direction,
                is_active: true,
            }),
        )
        .await?;
    }

    Ok(())
}
