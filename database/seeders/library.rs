use laravel::db::seeder;
use laravel::model::{create, joined};
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

use crate::models::{
    Audio, Author, Book, BookStatus, Bookable, BookableRole, Booker, BookerType, Category, Collection, Language,
    Manuscript, ManuscriptStatus, MediaStatus, Publisher, Series, Shelf, Tag, User, Version, Video,
};

struct AuthorSeed {
    full_name: &'static str,
    famous_name: &'static str,
    slug: &'static str,
    death_hijri_year: i32,
    century: i16,
    madhab: Option<&'static str>,
    region: &'static str,
    bio: &'static str,
}

const AUTHORS: &[AuthorSeed] = &[
    AuthorSeed {
        full_name: "إسماعيل بن عمر بن كثير القرشي الدمشقي",
        famous_name: "ابن كثير",
        slug: "ibn-kathir",
        death_hijri_year: 774,
        century: 8,
        madhab: Some("شافعي"),
        region: "دمشق",
        bio: "محدث ومفسر ومؤرخ، صاحب البداية والنهاية وتفسير القرآن العظيم.",
    },
    AuthorSeed {
        full_name: "محمد بن إسماعيل بن إبراهيم البخاري",
        famous_name: "البخاري",
        slug: "bukhari",
        death_hijri_year: 256,
        century: 3,
        madhab: None,
        region: "بخارى",
        bio: "إمام الحديث، صاحب الجامع الصحيح المسند من حديث رسول الله ﷺ.",
    },
    AuthorSeed {
        full_name: "محمد بن جرير بن يزيد الطبري",
        famous_name: "الطبري",
        slug: "tabari",
        death_hijri_year: 310,
        century: 4,
        madhab: None,
        region: "بغداد",
        bio: "مفسر ومؤرخ، صاحب جامع البيان وتاريخ الأمم والملوك.",
    },
    AuthorSeed {
        full_name: "محمد بن عبد الله بن مالك الطائي الجياني",
        famous_name: "ابن مالك",
        slug: "ibn-malik",
        death_hijri_year: 672,
        century: 7,
        madhab: Some("مالكي"),
        region: "الأندلس",
        bio: "نحوي أندلسي، صاحب الألفية والكافية الشافية في النحو.",
    },
    AuthorSeed {
        full_name: "أبو حامد محمد بن محمد الغزالي الطوسي",
        famous_name: "الغزالي",
        slug: "ghazali",
        death_hijri_year: 505,
        century: 6,
        madhab: Some("شافعي"),
        region: "نيسابور",
        bio: "متكلم وأصولي وصوفي، صاحب إحياء علوم الدين والمستصفى.",
    },
    AuthorSeed {
        full_name: "عبد الرحمن بن محمد بن خلدون الحضرمي",
        famous_name: "ابن خلدون",
        slug: "ibn-khaldun",
        death_hijri_year: 808,
        century: 9,
        madhab: Some("مالكي"),
        region: "تونس",
        bio: "مؤرخ وعالم اجتماع، صاحب المقدمة والكتاب العبر.",
    },
    AuthorSeed {
        full_name: "علي بن أحمد بن سعيد بن حزم الأندلسي",
        famous_name: "ابن حزم",
        slug: "ibn-hazm",
        death_hijri_year: 456,
        century: 5,
        madhab: Some("ظاهري"),
        region: "الأندلس",
        bio: "فقيه وأصولي وأديب، صاحب المحلى وطوق الحمامة.",
    },
    AuthorSeed {
        full_name: "عبد الرحمن بن أبي بكر بن محمد السيوطي",
        famous_name: "السيوطي",
        slug: "suyuti",
        death_hijri_year: 911,
        century: 10,
        madhab: Some("شافعي"),
        region: "القاهرة",
        bio: "حافظ ومؤلف غزير الإنتاج، صاحب الإتقان في علوم القرآن وجمع الجوامع.",
    },
];

struct PublisherSeed {
    name: &'static str,
    slug: &'static str,
    city: &'static str,
    country_code: &'static str,
    establishment_year: i32,
    is_academic: bool,
}

const PUBLISHERS: &[PublisherSeed] = &[
    PublisherSeed {
        name: "دار الكتب العلمية",
        slug: "dar-al-kutub-al-ilmiyah",
        city: "بيروت",
        country_code: "LB",
        establishment_year: 1968,
        is_academic: false,
    },
    PublisherSeed {
        name: "مؤسسة الرسالة ناشرون",
        slug: "risala-publishers",
        city: "بيروت",
        country_code: "LB",
        establishment_year: 1970,
        is_academic: false,
    },
    PublisherSeed {
        name: "دار المعارف",
        slug: "dar-al-maarif",
        city: "القاهرة",
        country_code: "EG",
        establishment_year: 1890,
        is_academic: false,
    },
    PublisherSeed {
        name: "مجمع الملك فهد لطباعة المصحف الشريف",
        slug: "king-fahd-complex",
        city: "المدينة المنورة",
        country_code: "SA",
        establishment_year: 1984,
        is_academic: true,
    },
];

struct BookerSeed {
    name: &'static str,
    slug: &'static str,
    booker_type: BookerType,
    country: &'static str,
    bio: &'static str,
}

const BOOKERS: &[BookerSeed] = &[
    BookerSeed {
        name: "محمد عبد الرحمن",
        slug: "mohammed-abdulrahman",
        booker_type: BookerType::Person,
        country: "مصر",
        bio: "محقق في التراث العربي والإسلامي.",
    },
    BookerSeed {
        name: "لجنة إحياء التراث",
        slug: "heritage-revival-committee",
        booker_type: BookerType::Committee,
        country: "الأردن",
        bio: "لجنة متخصصة في تحقيق النصوص وإخراجها.",
    },
    BookerSeed {
        name: "مجمع اللغة العربية",
        slug: "arabic-language-academy",
        booker_type: BookerType::Academy,
        country: "مصر",
        bio: "مجمع علمي يعنى باللغة العربية ومصطلحاتها.",
    },
    BookerSeed {
        name: "مؤسسة الفرقان للتراث الإسلامي",
        slug: "al-furqan-foundation",
        booker_type: BookerType::Organization,
        country: "المملكة المتحدة",
        bio: "مؤسسة بحثية متخصصة في فهرسة المخطوطات ونشر التراث.",
    },
    BookerSeed {
        name: "عبد الله بن سالم",
        slug: "abdullah-salem",
        booker_type: BookerType::Person,
        country: "المغرب",
        bio: "ناسخ ومدقق في المخطوطات المغربية.",
    },
];

struct ShelfSeed {
    name: &'static str,
    slug: &'static str,
    library: &'static str,
    hall: &'static str,
    cabinet: &'static str,
    shelf: &'static str,
}

const SHELVES: &[ShelfSeed] = &[
    ShelfSeed {
        name: "خزانة المخطوطات الشرقية",
        slug: "manuscripts-east",
        library: "مكتبة الأزهر",
        hall: "القاعة الشرقية",
        cabinet: "خزانة ١٢",
        shelf: "رف ٤",
    },
    ShelfSeed {
        name: "خزانة المجاميع",
        slug: "collections-shelf",
        library: "مكتبة الملك فهد",
        hall: "القاعة الرئيسية",
        cabinet: "خزانة ٤",
        shelf: "رف ١",
    },
    ShelfSeed {
        name: "خزانة المصادر المطبوعة",
        slug: "printed-sources",
        library: "دار الكتب المصرية",
        hall: "قاعة المصادر",
        cabinet: "خزانة ٧",
        shelf: "رف ٣",
    },
];

struct BookSeed {
    title: &'static str,
    slug: &'static str,
    author: usize,
    status: BookStatus,
    volumes: i32,
    pages: i32,
    category: &'static str,
    tags: &'static [&'static str],
    booker: usize,
    reviser: usize,
    is_featured: bool,
    abstract_text: &'static str,
    description: &'static str,
}

const BOOKS: &[BookSeed] = &[
    BookSeed {
        title: "البداية والنهاية",
        slug: "al-bidaya-wa-al-nihaya",
        author: 0,
        status: BookStatus::Published,
        volumes: 21,
        pages: 8400,
        category: "history",
        tags: &["history-tag", "editing-tag"],
        booker: 1,
        reviser: 3,
        is_featured: true,
        abstract_text: "تاريخ موسع من بدء الخلق إلى نهاية الدنيا، مع تراجم وأخبار.",
        description: "عمل تاريخي جامع لابن كثير، يجمع بين التفسير بالرواية والتراجم والحوادث مرتبة على السنين.",
    },
    BookSeed {
        title: "الجامع الصحيح",
        slug: "sahih-al-bukhari",
        author: 1,
        status: BookStatus::Published,
        volumes: 9,
        pages: 4200,
        category: "hadith-collections",
        tags: &["hadith-tag"],
        booker: 0,
        reviser: 1,
        is_featured: true,
        abstract_text: "أشهر كتب الحديث النبوي، مرتب على الأبواب الفقهية.",
        description: "الجامع الصحيح المسند للإمام البخاري، أورد فيه الأحاديث الصحيحة مرتبة على الأبواب.",
    },
    BookSeed {
        title: "جامع البيان عن تأويل آي القرآن",
        slug: "jami-al-bayan",
        author: 2,
        status: BookStatus::Scholarly,
        volumes: 30,
        pages: 12000,
        category: "tafsir",
        tags: &["tafsir-tag", "editing-tag"],
        booker: 1,
        reviser: 2,
        is_featured: true,
        abstract_text: "أول تفسير جامع بالمأثور، يذكر الأسانيد والأقوال في الآيات.",
        description: "تفسير الطبري، جامع لأقوال السلف مع الترجيح والبيان، وأصل من أصول التفسير بالمأثور.",
    },
    BookSeed {
        title: "ألفية ابن مالك",
        slug: "alfiyyat-ibn-malik",
        author: 3,
        status: BookStatus::Curriculum,
        volumes: 1,
        pages: 320,
        category: "grammar",
        tags: &["grammar-tag"],
        booker: 2,
        reviser: 0,
        is_featured: false,
        abstract_text: "منظومة في النحو والصرف، ألف بيت تقريبًا.",
        description: "الخلاصة الألفية في النحو، نظمها ابن مالك لتصير متنًا دراسيًا في مجالس النحو.",
    },
    BookSeed {
        title: "إحياء علوم الدين",
        slug: "ihya-ulum-al-din",
        author: 4,
        status: BookStatus::Revised,
        volumes: 4,
        pages: 2100,
        category: "sufism",
        tags: &["fiqh-tag", "usul-tag"],
        booker: 0,
        reviser: 1,
        is_featured: false,
        abstract_text: "كتاب جامع بين العبادات والسلوك وآفات النفس.",
        description: "عمل للغزالي يرتب علوم الدين على أربعة أرباع، يعنى بالظاهر والباطن وسلوك المريد.",
    },
    BookSeed {
        title: "مقدمة ابن خلدون",
        slug: "muqaddimat-ibn-khaldun",
        author: 5,
        status: BookStatus::Published,
        volumes: 1,
        pages: 600,
        category: "history",
        tags: &["history-tag"],
        booker: 4,
        reviser: 2,
        is_featured: true,
        abstract_text: "مقدمة في علم العمران البشري وأحوال الاجتماع.",
        description: "المقدمة التي صدر بها ابن خلدون كتابه العبر، وأرسى فيها قواعد علم العمران.",
    },
    BookSeed {
        title: "المحلى بالآثار",
        slug: "al-muhalla",
        author: 6,
        status: BookStatus::Verified,
        volumes: 12,
        pages: 3600,
        category: "fiqh",
        tags: &["fiqh-tag", "usul-tag"],
        booker: 3,
        reviser: 0,
        is_featured: false,
        abstract_text: "موسوعة فقهية مقارنة على مذهب الظاهرية.",
        description: "كتاب في الفقه المقارن للأندلسي، يعرض المسائل بالأثر ويناقش أقوال الفقهاء.",
    },
    BookSeed {
        title: "الإتقان في علوم القرآن",
        slug: "al-itqan",
        author: 7,
        status: BookStatus::Transcribed,
        volumes: 2,
        pages: 900,
        category: "quran-sciences",
        tags: &["tafsir-tag"],
        booker: 2,
        reviser: 1,
        is_featured: false,
        abstract_text: "موسوعة في علوم القرآن وعلومه وأنواعه.",
        description: "كتاب السيوطي في علوم القرآن، يجمع ثمانين نوعًا من أنواع علوم القرآن مع التمثيل والتحرير.",
    },
];

struct ManuscriptSeed {
    title: &'static str,
    slug: &'static str,
    author: usize,
    book: Option<&'static str>,
    status: ManuscriptStatus,
    work_code: &'static str,
    original_title: &'static str,
    catalog_number: &'static str,
    parts: &'static str,
    scribe: &'static str,
    copy_hijri_year: i32,
    century: i32,
    script_type: &'static str,
    material_type: &'static str,
    folios: i32,
    lines: i32,
    width_cm: i32,
    height_cm: i32,
    physical_condition: &'static str,
    repository: &'static str,
    shelf_mark: &'static str,
    collection: &'static str,
    country: &'static str,
    city: &'static str,
    is_autograph: bool,
    notes: &'static str,
    description: &'static str,
}

const MANUSCRIPTS: &[ManuscriptSeed] = &[
    ManuscriptSeed {
        title: "نسخة خطية من الجامع الصحيح",
        slug: "sahih-bukhari-manuscript",
        author: 1,
        book: Some("sahih-al-bukhari"),
        status: ManuscriptStatus::Edited,
        work_code: "MS-BUKHARI-01",
        original_title: "الجامع الصحيح المسند من حديث رسول الله ﷺ",
        catalog_number: "MS-124",
        parts: "4",
        scribe: "عبد الله بن محمد العباسي",
        copy_hijri_year: 812,
        century: 9,
        script_type: "نسخ",
        material_type: "ورق",
        folios: 320,
        lines: 25,
        width_cm: 28,
        height_cm: 20,
        physical_condition: "جيدة جداً",
        repository: "مكتبة الملك عبد العزيز",
        shelf_mark: "مخطوط ١٢٤",
        collection: "مجموعة الحرمين",
        country: "السعودية",
        city: "المدينة المنورة",
        is_autograph: false,
        notes: "نسخة قوبلت على أصل مقروء، وعليها سماعات وبلاغات بخطوط مختلفة.",
        description: "نسخة قوبلت على أصل مقروء، وعليها سماعات وبلاغات بخطوط مختلفة.",
    },
    ManuscriptSeed {
        title: "جزء من تفسير الطبري",
        slug: "tabari-tafsir-fragment",
        author: 2,
        book: Some("jami-al-bayan"),
        status: ManuscriptStatus::Collated,
        work_code: "MS-TABARI-01",
        original_title: "جامع البيان عن تأويل آي القرآن",
        catalog_number: "تفسير ٤٥",
        parts: "1",
        scribe: "أحمد بن علي المقري",
        copy_hijri_year: 720,
        century: 8,
        script_type: "نسخ",
        material_type: "رق",
        folios: 180,
        lines: 31,
        width_cm: 32,
        height_cm: 24,
        physical_condition: "متوسطة",
        repository: "مكتبة الأزهر",
        shelf_mark: "تفسير ٤٥",
        collection: "مجموعة الأزهر",
        country: "مصر",
        city: "القاهرة",
        is_autograph: false,
        notes: "أول ورقة من الجزء ناقصة، وبقية الجزء تامة.",
        description: "جزء من تفسير الطبري، أول ورقة منه ناقصة، وبقية الجزء تامة.",
    },
    ManuscriptSeed {
        title: "ألفية ابن مالك بخط المؤلف",
        slug: "alfiyya-autograph",
        author: 3,
        book: Some("alfiyyat-ibn-malik"),
        status: ManuscriptStatus::Published,
        work_code: "MS-ALFIYYA-01",
        original_title: "الخلاصة الألفية في النحو",
        catalog_number: "عربي ٢٢",
        parts: "1",
        scribe: "محمد بن عبد الله بن مالك",
        copy_hijri_year: 669,
        century: 7,
        script_type: "أندلسي",
        material_type: "ورق",
        folios: 40,
        lines: 19,
        width_cm: 21,
        height_cm: 15,
        physical_condition: "ممتازة",
        repository: "مكتبة الفاتيكان",
        shelf_mark: "عربي ٢٢",
        collection: "المجموعة الشرقية",
        country: "الفاتيكان",
        city: "روما",
        is_autograph: true,
        notes: "نسخة بخط المؤلف، عليها تصحيحات وإضافات في الهوامش.",
        description: "نسخة بخط المؤلف، عليها تصحيحات وإضافات في الهوامش.",
    },
    ManuscriptSeed {
        title: "إجازة حديثية",
        slug: "hadith-ijaza",
        author: 7,
        book: None,
        status: ManuscriptStatus::Typeset,
        work_code: "MS-IJAZA-01",
        original_title: "إجازة حديثية",
        catalog_number: "إجازات ٣",
        parts: "1",
        scribe: "عائشة بنت أحمد",
        copy_hijri_year: 1010,
        century: 11,
        script_type: "ثلث",
        material_type: "ورق",
        folios: 8,
        lines: 15,
        width_cm: 24,
        height_cm: 17,
        physical_condition: "جيدة",
        repository: "مكتبة الفرقان",
        shelf_mark: "إجازات ٣",
        collection: "مجموعة الفرقان",
        country: "المملكة المتحدة",
        city: "لندن",
        is_autograph: false,
        notes: "إجازة في الحديث النبوي بخط امرأة من أهل العلم، وفيها أسماء المشايخ.",
        description: "إجازة في الحديث النبوي، بخط امرأة من أهل العلم، وفيها أسماء المشايخ.",
    },
    ManuscriptSeed {
        title: "المحلى بالآثار",
        slug: "al-muhalla-manuscript",
        author: 6,
        book: Some("al-muhalla"),
        status: ManuscriptStatus::Edited,
        work_code: "MS-MUHALLA-01",
        original_title: "المحلى بالآثار",
        catalog_number: "فقه ٩٩",
        parts: "12",
        scribe: "علي بن يوسف الأندلسي",
        copy_hijri_year: 640,
        century: 7,
        script_type: "مغربي",
        material_type: "ورق",
        folios: 260,
        lines: 23,
        width_cm: 30,
        height_cm: 22,
        physical_condition: "جيدة",
        repository: "دار الكتب المصرية",
        shelf_mark: "فقه ٩٩",
        collection: "المجموعة الفقهية",
        country: "مصر",
        city: "القاهرة",
        is_autograph: false,
        notes: "نسخة مغربية مشكولة في مواضع، وعليها تعليقات فقهية.",
        description: "نسخة مغربية مشكولة في مواضع، وعليها تعليقات فقهية.",
    },
    ManuscriptSeed {
        title: "مقدمة ابن خلدون",
        slug: "muqaddima-manuscript",
        author: 5,
        book: Some("muqaddimat-ibn-khaldun"),
        status: ManuscriptStatus::Draft,
        work_code: "MS-MUQADDIMA-01",
        original_title: "مقدمة ابن خلدون",
        catalog_number: "تاريخ ٥",
        parts: "1",
        scribe: "المؤلف",
        copy_hijri_year: 779,
        century: 8,
        script_type: "مغربي",
        material_type: "ورق",
        folios: 130,
        lines: 27,
        width_cm: 26,
        height_cm: 19,
        physical_condition: "متوسطة",
        repository: "مكتبة تونس الوطنية",
        shelf_mark: "تاريخ ٥",
        collection: "مجموعة تونس",
        country: "تونس",
        city: "تونس",
        is_autograph: true,
        notes: "مسودة بخط المؤلف، فيها تصحيحات وشطب، وتختلف عن النسخة المطبوعة.",
        description: "مسودة بخط المؤلف، فيها تصحيحات وشطب، وتختلف عن النسخة المطبوعة.",
    },
];

struct AudioSeed {
    title: &'static str,
    slug: &'static str,
    status: MediaStatus,
    event_code: &'static str,
    speaker: &'static str,
    book: Option<&'static str>,
    series: Option<&'static str>,
    episode: Option<i32>,
    hijri_year: i32,
    duration_ms: i64,
    format: &'static str,
    bitrate: i32,
    sample_rate: i32,
    file_size_bytes: i64,
    is_featured: bool,
    description: &'static str,
    base_audio: Option<&'static str>,
    keep_priority: i16,
    folder: &'static str,
    file_last_modified_at: &'static str,
}

const AUDIOS: &[AudioSeed] = &[
    AudioSeed {
        title: "دروس في التفسير: سورة الفاتحة",
        slug: "audio-tafsir-fatiha",
        status: MediaStatus::Published,
        event_code: "AU-TAFSIR-01",
        speaker: "الشيخ عبد الله السالم",
        book: Some("jami-al-bayan"),
        series: Some("دروس في التفسير"),
        episode: Some(1),
        hijri_year: 1445,
        duration_ms: 3_600_000,
        format: "mp3",
        bitrate: 128,
        sample_rate: 44_100,
        file_size_bytes: 57_600_000,
        is_featured: true,
        description: "الدرس الأول في سلسلة التفسير، يتناول معاني الفاتحة وأقوال المفسرين.",
        base_audio: None,
        keep_priority: 10,
        folder: "imports/audio/tafsir",
        file_last_modified_at: "2025-02-10T09:15:00Z",
    },
    AudioSeed {
        title: "شرح صحيح البخاري: كتاب الإيمان",
        slug: "audio-bukhari-iman",
        status: MediaStatus::Published,
        event_code: "AU-BUKHARI-01",
        speaker: "الشيخ عبد الله السالم",
        book: Some("sahih-al-bukhari"),
        series: Some("شرح صحيح البخاري"),
        episode: Some(1),
        hijri_year: 1445,
        duration_ms: 4_200_000,
        format: "mp3",
        bitrate: 192,
        sample_rate: 44_100,
        file_size_bytes: 100_800_000,
        is_featured: true,
        description: "شرح أحاديث كتاب الإيمان، مع بيان الفوائد الحديثية والفقهية.",
        base_audio: None,
        keep_priority: 10,
        folder: "imports/audio/bukhari",
        file_last_modified_at: "2025-02-11T11:30:00Z",
    },
    AudioSeed {
        title: "مجلس النحو: المقدمة",
        slug: "audio-grammar-intro",
        status: MediaStatus::Verified,
        event_code: "AU-GRAMMAR-01",
        speaker: "الأستاذة فاطمة الزهراء",
        book: Some("alfiyyat-ibn-malik"),
        series: Some("مجالس النحو"),
        episode: Some(1),
        hijri_year: 1444,
        duration_ms: 2_400_000,
        format: "wav",
        bitrate: 320,
        sample_rate: 48_000,
        file_size_bytes: 96_000_000,
        is_featured: false,
        description: "مقدمة في أبواب النحو، وقراءة أول الأبيات من الألفية.",
        base_audio: None,
        keep_priority: 5,
        folder: "imports/audio/grammar",
        file_last_modified_at: "2024-12-20T14:00:00Z",
    },
    AudioSeed {
        title: "خطبة: فضل طلب العلم",
        slug: "audio-khutbah-knowledge",
        status: MediaStatus::Published,
        event_code: "AU-KHUTBAH-01",
        speaker: "الشيخ سالم بن محمد",
        book: None,
        series: None,
        episode: None,
        hijri_year: 1443,
        duration_ms: 1_800_000,
        format: "mp3",
        bitrate: 128,
        sample_rate: 44_100,
        file_size_bytes: 28_800_000,
        is_featured: false,
        description: "خطبة جمعة عن آداب طالب العلم وفضل مجالس الذكر.",
        base_audio: None,
        keep_priority: 1,
        folder: "imports/audio/khutbah",
        file_last_modified_at: "2024-09-06T08:00:00Z",
    },
    AudioSeed {
        title: "محاضرة: مناهج المحدثين",
        slug: "audio-hadith-methods",
        status: MediaStatus::Draft,
        event_code: "AU-HADITH-01",
        speaker: "د. أحمد الجبوري",
        book: None,
        series: None,
        episode: None,
        hijri_year: 1446,
        duration_ms: 5_100_000,
        format: "aac",
        bitrate: 192,
        sample_rate: 48_000,
        file_size_bytes: 122_400_000,
        is_featured: false,
        description: "محاضرة تعرض مناهج المحدثين في التصنيف ونقد الأسانيد.",
        base_audio: None,
        keep_priority: 1,
        folder: "imports/audio/hadith",
        file_last_modified_at: "2025-03-02T16:45:00Z",
    },
    AudioSeed {
        title: "قراءة في مقدمة ابن خلدون",
        slug: "audio-muqaddima-reading",
        status: MediaStatus::Revised,
        event_code: "AU-MUQADDIMA-01",
        speaker: "د. ليلى القاسم",
        book: Some("muqaddimat-ibn-khaldun"),
        series: None,
        episode: None,
        hijri_year: 1444,
        duration_ms: 2_700_000,
        format: "mp3",
        bitrate: 128,
        sample_rate: 44_100,
        file_size_bytes: 43_200_000,
        is_featured: false,
        description: "قراءة موجهة في فصل العصببية والدولة من مقدمة ابن خلدون.",
        base_audio: None,
        keep_priority: 5,
        folder: "imports/audio/muqaddima",
        file_last_modified_at: "2024-11-15T10:20:00Z",
    },
    AudioSeed {
        title: "دروس في التفسير: سورة الفاتحة (النسخة المنقّحة)",
        slug: "audio-tafsir-fatiha-revised",
        status: MediaStatus::Published,
        event_code: "AU-TAFSIR-01R",
        speaker: "الشيخ عبد الله السالم",
        book: Some("jami-al-bayan"),
        series: Some("دروس في التفسير"),
        episode: Some(1),
        hijri_year: 1445,
        duration_ms: 3_540_000,
        format: "mp3",
        bitrate: 192,
        sample_rate: 44_100,
        file_size_bytes: 84_960_000,
        is_featured: false,
        description: "نسخة منقحة من الدرس الأول في سلسلة التفسير، اعتُمدت بعد مراجعة التسجيل الأصلي.",
        base_audio: Some("audio-tafsir-fatiha"),
        keep_priority: 3,
        folder: "imports/audio/tafsir/revised",
        file_last_modified_at: "2025-02-14T12:30:00Z",
    },
];

struct VideoSeed {
    title: &'static str,
    slug: &'static str,
    status: MediaStatus,
    event_code: &'static str,
    speaker: &'static str,
    book: Option<&'static str>,
    series: Option<&'static str>,
    season: Option<i32>,
    episode: Option<i32>,
    hijri_year: i32,
    duration_ms: i64,
    format: &'static str,
    bitrate: i32,
    file_size_bytes: i64,
    is_featured: bool,
    description: &'static str,
    base_video: Option<&'static str>,
    keep_priority: i16,
    animated_preview_path: Option<&'static str>,
    folder: &'static str,
    file_last_modified_at: &'static str,
}

const VIDEOS: &[VideoSeed] = &[
    VideoSeed {
        title: "محاضرة: أصول التفسير",
        slug: "video-usul-tafsir",
        status: MediaStatus::Published,
        event_code: "VD-USUL-01",
        speaker: "د. أحمد الجبوري",
        book: Some("jami-al-bayan"),
        series: Some("دروس في التفسير"),
        season: Some(1),
        episode: Some(2),
        hijri_year: 1445,
        duration_ms: 4_500_000,
        format: "mp4",
        bitrate: 3_000,
        file_size_bytes: 1_800_000_000,
        is_featured: true,
        description: "محاضرة في قواعد التفسير ومصادره ومناهج المفسرين.",
        base_video: None,
        keep_priority: 10,
        animated_preview_path: Some("thumbs/previews/video-usul-tafsir.gif"),
        folder: "imports/videos/usul-tafsir",
        file_last_modified_at: "2025-02-10T09:45:00Z",
    },
    VideoSeed {
        title: "ندوة: تحقيق المخطوطات",
        slug: "video-manuscript-editing",
        status: MediaStatus::Published,
        event_code: "VD-EDITING-01",
        speaker: "لجنة إحياء التراث",
        book: None,
        series: None,
        season: None,
        episode: None,
        hijri_year: 1445,
        duration_ms: 5_400_000,
        format: "mp4",
        bitrate: 3_000,
        file_size_bytes: 2_160_000_000,
        is_featured: false,
        description: "ندوة عملية في وصف النسخ الخطية واختيار أصول التحقيق.",
        base_video: None,
        keep_priority: 1,
        animated_preview_path: None,
        folder: "imports/videos/editing",
        file_last_modified_at: "2025-01-18T13:00:00Z",
    },
    VideoSeed {
        title: "درس تطبيقي في النحو",
        slug: "video-grammar-lesson",
        status: MediaStatus::Verified,
        event_code: "VD-GRAMMAR-01",
        speaker: "الأستاذة فاطمة الزهراء",
        book: Some("alfiyyat-ibn-malik"),
        series: Some("مجالس النحو"),
        season: Some(1),
        episode: Some(3),
        hijri_year: 1444,
        duration_ms: 3_300_000,
        format: "webm",
        bitrate: 1_500,
        file_size_bytes: 825_000_000,
        is_featured: false,
        description: "إعراب تطبيقي لأبيات من الألفية أمام السبورة.",
        base_video: None,
        keep_priority: 5,
        animated_preview_path: Some("thumbs/previews/video-grammar-lesson.webp"),
        folder: "imports/videos/grammar",
        file_last_modified_at: "2024-12-21T09:30:00Z",
    },
    VideoSeed {
        title: "لقاء: تاريخ الطباعة العربية",
        slug: "video-arabic-printing",
        status: MediaStatus::Draft,
        event_code: "VD-PRINTING-01",
        speaker: "د. ليلى القاسم",
        book: None,
        series: None,
        season: None,
        episode: None,
        hijri_year: 1446,
        duration_ms: 4_200_000,
        format: "mp4",
        bitrate: 3_000,
        file_size_bytes: 1_680_000_000,
        is_featured: false,
        description: "لقاء عن بدايات المطبعة العربية وأثرها في انتشار الكتب.",
        base_video: None,
        keep_priority: 1,
        animated_preview_path: None,
        folder: "imports/videos/printing",
        file_last_modified_at: "2025-03-05T10:10:00Z",
    },
    VideoSeed {
        title: "جولة في خزانة المخطوطات",
        slug: "video-manuscript-tour",
        status: MediaStatus::Published,
        event_code: "VD-TOUR-01",
        speaker: "الشيخ سالم بن محمد",
        book: None,
        series: None,
        season: None,
        episode: None,
        hijri_year: 1445,
        duration_ms: 2_100_000,
        format: "mkv",
        bitrate: 6_000,
        file_size_bytes: 2_100_000_000,
        is_featured: false,
        description: "جولة مصورة في خزانة المخطوطات وأدوات حفظها وفهرستها.",
        base_video: None,
        keep_priority: 5,
        animated_preview_path: Some("thumbs/previews/video-manuscript-tour.gif"),
        folder: "imports/videos/tour",
        file_last_modified_at: "2024-10-12T15:20:00Z",
    },
    VideoSeed {
        title: "محاضرة: أصول التفسير (النسخة المعتمدة)",
        slug: "video-usul-tafsir-approved",
        status: MediaStatus::Published,
        event_code: "VD-USUL-01A",
        speaker: "د. أحمد الجبوري",
        book: Some("jami-al-bayan"),
        series: Some("دروس في التفسير"),
        season: Some(1),
        episode: Some(2),
        hijri_year: 1445,
        duration_ms: 4_440_000,
        format: "mp4",
        bitrate: 3_000,
        file_size_bytes: 1_665_000_000,
        is_featured: false,
        description: "نسخة معتمدة من محاضرة أصول التفسير بعد معالجة الصوت والصورة.",
        base_video: Some("video-usul-tafsir"),
        keep_priority: 4,
        animated_preview_path: Some("thumbs/previews/video-usul-tafsir-approved.gif"),
        folder: "imports/videos/usul-tafsir/approved",
        file_last_modified_at: "2025-02-14T13:15:00Z",
    },
];

struct VersionSeed {
    book: &'static str,
    publisher: &'static str,
    title: &'static str,
    edition_number: i32,
    format: &'static str,
    file_size_bytes: i64,
    edition_gregorian_year: i32,
    pages_count: i32,
}

const VERSIONS: &[VersionSeed] = &[
    VersionSeed {
        book: "al-bidaya-wa-al-nihaya",
        publisher: "dar-al-kutub-al-ilmiyah",
        title: "البداية والنهاية - طبعة دار الكتب العلمية",
        edition_number: 2,
        format: "pdf",
        file_size_bytes: 48_234_496,
        edition_gregorian_year: 1998,
        pages_count: 8_400,
    },
    VersionSeed {
        book: "sahih-al-bukhari",
        publisher: "risala-publishers",
        title: "الجامع الصحيح - طبعة مؤسسة الرسالة",
        edition_number: 3,
        format: "pdf",
        file_size_bytes: 26_738_688,
        edition_gregorian_year: 2010,
        pages_count: 4_200,
    },
    VersionSeed {
        book: "jami-al-bayan",
        publisher: "dar-al-maarif",
        title: "جامع البيان في تفسير القرآن - طبعة دار المعارف",
        edition_number: 1,
        format: "pdf",
        file_size_bytes: 78_643_200,
        edition_gregorian_year: 1968,
        pages_count: 12_000,
    },
    VersionSeed {
        book: "alfiyyat-ibn-malik",
        publisher: "dar-al-maarif",
        title: "ألفية ابن مالك - طبعة مشروحة",
        edition_number: 4,
        format: "pdf",
        file_size_bytes: 4_718_592,
        edition_gregorian_year: 2005,
        pages_count: 320,
    },
    VersionSeed {
        book: "ihya-ulum-al-din",
        publisher: "risala-publishers",
        title: "إحياء علوم الدين - طبعة مؤسسة الرسالة",
        edition_number: 2,
        format: "pdf",
        file_size_bytes: 18_874_368,
        edition_gregorian_year: 1997,
        pages_count: 2_100,
    },
    VersionSeed {
        book: "muqaddimat-ibn-khaldun",
        publisher: "dar-al-kutub-al-ilmiyah",
        title: "مقدمة ابن خلدون - طبعة دار الكتب العلمية",
        edition_number: 1,
        format: "pdf",
        file_size_bytes: 9_437_184,
        edition_gregorian_year: 2004,
        pages_count: 600,
    },
    VersionSeed {
        book: "al-muhalla",
        publisher: "dar-al-kutub-al-ilmiyah",
        title: "المحلى بالآثار - طبعة دار الكتب العلمية",
        edition_number: 1,
        format: "pdf",
        file_size_bytes: 33_554_432,
        edition_gregorian_year: 1988,
        pages_count: 3_600,
    },
    VersionSeed {
        book: "al-itqan",
        publisher: "king-fahd-complex",
        title: "الإتقان في علوم القرآن - طبعة مجمع الملك فهد",
        edition_number: 1,
        format: "pdf",
        file_size_bytes: 12_582_912,
        edition_gregorian_year: 2008,
        pages_count: 900,
    },
];

struct CollectionSeed {
    name: &'static str,
    slug: &'static str,
    description: &'static str,
    is_public: bool,
}

const COLLECTIONS: &[CollectionSeed] = &[
    CollectionSeed {
        name: "أصول التفسير",
        slug: "usul-al-tafsir",
        description: "مختارات في قواعد التفسير ومناهجه.",
        is_public: true,
    },
    CollectionSeed {
        name: "كتب الحديث",
        slug: "hadith-library",
        description: "مجاميع الحديث وشروحه.",
        is_public: true,
    },
    CollectionSeed {
        name: "رسائل النحو",
        slug: "grammar-letters",
        description: "دراسات ومتون في النحو والصرف.",
        is_public: true,
    },
    CollectionSeed {
        name: "محاضرات صوتية",
        slug: "audio-lectures",
        description: "تسجيلات الدروس والمحاضرات.",
        is_public: false,
    },
];

/// Seed the archive's library: authors, publishers, contributors, shelves, works, copies, media,
/// and collections.
///
/// Rows are matched by their unique slug (or the parent title), and join rows are only written
/// when the relation is still empty, so the seeder can run again without duplicating anything.
#[seeder]
pub async fn library() -> laravel::Result<()> {
    super::users().await?;
    super::languages().await?;
    super::taxonomy().await?;

    let arabic = Language::query()
        .filter(Language::code.eq("ar"))
        .first_or_fail()
        .await?;
    let authors = seed_authors().await?;
    seed_publishers().await?;
    let bookers = seed_bookers().await?;
    seed_shelves().await?;
    seed_books(&authors, &bookers, &arabic).await?;
    seed_versions().await?;
    seed_manuscripts(&authors, &arabic).await?;
    seed_media(&arabic).await?;
    seed_collections().await?;

    Ok(())
}

async fn seed_authors() -> laravel::Result<Vec<Author>> {
    let mut authors = Vec::with_capacity(AUTHORS.len());

    for seed in AUTHORS {
        authors.push(
            Author::first_or_create(
                Author::slug.eq(seed.slug),
                create!(Author::factory() {
                    full_name: seed.full_name,
                    famous_name: seed.famous_name,
                    slug: seed.slug,
                    death_hijri_year: Some(seed.death_hijri_year),
                    century_hijri: Some(seed.century),
                    madhab: seed.madhab.map(str::to_owned),
                    original_region: Some(seed.region.to_owned()),
                    bio: Some(seed.bio.to_owned()),
                    is_verified: true,
                }),
            )
            .await?,
        );
    }

    Ok(authors)
}

async fn seed_publishers() -> laravel::Result<()> {
    for seed in PUBLISHERS {
        Publisher::first_or_create(
            Publisher::slug.eq(seed.slug),
            create!(Publisher::factory() {
                name: seed.name,
                slug: seed.slug,
                city: Some(seed.city.to_owned()),
                country_code: Some(seed.country_code.to_owned()),
                establishment_year: Some(seed.establishment_year),
                is_academic: seed.is_academic,
            }),
        )
        .await?;
    }

    Ok(())
}

async fn seed_bookers() -> laravel::Result<Vec<Booker>> {
    let mut bookers = Vec::with_capacity(BOOKERS.len());

    for seed in BOOKERS {
        bookers.push(
            Booker::first_or_create(
                Booker::slug.eq(seed.slug),
                create!(Booker::factory().of_type(seed.booker_type) {
                    name: seed.name,
                    slug: seed.slug,
                    country: Some(seed.country.to_owned()),
                    bio: Some(seed.bio.to_owned()),
                }),
            )
            .await?,
        );
    }

    Ok(bookers)
}

async fn seed_shelves() -> laravel::Result<()> {
    for seed in SHELVES {
        Shelf::first_or_create(
            Shelf::slug.eq(seed.slug),
            create!(Shelf::factory() {
                name: seed.name,
                slug: seed.slug,
                library_name: Some(seed.library.to_owned()),
                hall_name: Some(seed.hall.to_owned()),
                cabinet_number: Some(seed.cabinet.to_owned()),
                shelf_number: Some(seed.shelf.to_owned()),
            }),
        )
        .await?;
    }

    Ok(())
}

async fn seed_books(authors: &[Author], bookers: &[Booker], arabic: &Language) -> laravel::Result<()> {
    for seed in BOOKS {
        let author = &authors[seed.author];
        let book = Book::first_or_create(
            Book::slug.eq(seed.slug),
            create!(Book::factory() {
                title: seed.title,
                slug: seed.slug,
                author: Some(author.famous_name.clone()),
                author_death_hijri_year: Some(AUTHORS[seed.author].death_hijri_year),
                volumes_count: seed.volumes,
                pages_count: seed.pages,
                status: seed.status,
                original_language_id: Some(arabic.id),
                abstract_text: Some(seed.abstract_text.to_owned()),
                description: Some(seed.description.to_owned()),
                is_featured: seed.is_featured,
                license_type: "public_domain",
                copyright_status: "public_domain",
            }),
        )
        .await?;

        if book.authors().count().await? == 0 {
            book.authors().attach(author).await?;
        }
        if book.categories().count().await? == 0 {
            let category = Category::query()
                .filter(Category::slug.eq(seed.category))
                .first_or_fail()
                .await?;
            book.categories().attach(&category).await?;
        }
        if book.tags().count().await? == 0 {
            book.tags().attach(tags(seed.tags).await?).await?;
        }
        if book.bookers().count().await? == 0 {
            book.bookers()
                .attach((
                    &bookers[seed.booker],
                    joined!(Bookable {
                        role: BookableRole::Investigator,
                        order_index: 0,
                    }),
                ))
                .await?;
            book.bookers()
                .attach((
                    &bookers[seed.reviser],
                    joined!(Bookable {
                        role: BookableRole::Reviser,
                        order_index: 1,
                    }),
                ))
                .await?;
        }
    }

    Ok(())
}

async fn seed_versions() -> laravel::Result<()> {
    for seed in VERSIONS {
        let book = Book::query().filter(Book::slug.eq(seed.book)).first_or_fail().await?;
        let publisher = Publisher::query()
            .filter(Publisher::slug.eq(seed.publisher))
            .first_or_fail()
            .await?;

        Version::first_or_create(
            Version::versionable_id.eq(book.id)
                & Version::edition_number.eq(seed.edition_number)
                & Version::deleted_at.is_null(),
            create!(Version::factory().of_book(&book).published_by(&publisher) {
                title: Some(seed.title.to_owned()),
                edition_number: seed.edition_number,
                format: seed.format.to_owned(),
                file_size_bytes: seed.file_size_bytes,
                edition_gregorian_year: Some(seed.edition_gregorian_year),
                pages_count: Some(seed.pages_count),
            }),
        )
        .await?;
    }

    Ok(())
}

async fn seed_manuscripts(authors: &[Author], arabic: &Language) -> laravel::Result<()> {
    for seed in MANUSCRIPTS {
        let book_id = match seed.book {
            Some(slug) => Some(Book::query().filter(Book::slug.eq(slug)).first_or_fail().await?.id),
            None => None,
        };

        let manuscript = Manuscript::first_or_create(
            Manuscript::slug.eq(seed.slug),
            create!(Manuscript::factory().with_status(seed.status) {
                title: seed.title,
                slug: seed.slug,
                book_id,
                language_id: Some(arabic.id),
                work_code: Some(seed.work_code.to_owned()),
                original_title: Some(seed.original_title.to_owned()),
                catalog_number: Some(seed.catalog_number.to_owned()),
                parts: Some(seed.parts.to_owned()),
                scribe: Some(seed.scribe.to_owned()),
                copy_hijri_year: Some(seed.copy_hijri_year),
                copy_date: Some(format!("{} هـ", seed.copy_hijri_year)),
                century: Some(seed.century),
                script_type: Some(seed.script_type.to_owned()),
                material_type: Some(seed.material_type.to_owned()),
                folios_count: Some(seed.folios),
                lines_per_page: Some(seed.lines),
                width_cm: Some(Decimal::from(seed.width_cm)),
                height_cm: Some(Decimal::from(seed.height_cm)),
                physical_condition: Some(seed.physical_condition.to_owned()),
                repository: Some(seed.repository.to_owned()),
                shelf_mark: Some(seed.shelf_mark.to_owned()),
                collection_name: Some(seed.collection.to_owned()),
                country: Some(seed.country.to_owned()),
                city: Some(seed.city.to_owned()),
                is_autograph: seed.is_autograph,
                notes: Some(seed.notes.to_owned()),
                description: Some(seed.description.to_owned()),
                is_verified: true,
            }),
        )
        .await?;

        if manuscript.authors().count().await? == 0 {
            manuscript.authors().attach(&authors[seed.author]).await?;
        }
        if manuscript.tags().count().await? == 0 {
            manuscript
                .tags()
                .attach(tags(&["manuscript-tag", "cataloging-tag"]).await?)
                .await?;
        }
    }

    Ok(())
}

async fn seed_media(arabic: &Language) -> laravel::Result<()> {
    for seed in AUDIOS {
        let book_id = optional_book_id(seed.book).await?;
        let series_id = optional_series_id(seed.series).await?;
        let base_audio_id = optional_audio(seed.base_audio).await?.map(|audio| audio.id);

        let audio = Audio::first_or_create(
            Audio::slug.eq(seed.slug),
            create!(Audio::factory()
                .with_status(seed.status)
                .with_keep_priority(seed.keep_priority)
                .with_source(seed.folder, seed_timestamp(seed.file_last_modified_at)) {
                title: seed.title,
                slug: seed.slug,
                event_code: Some(seed.event_code.to_owned()),
                speaker: Some(seed.speaker.to_owned()),
                book_id,
                series_id,
                base_audio_id,
                episode_number: seed.episode,
                recording_hijri_year: Some(seed.hijri_year),
                duration_ms: seed.duration_ms,
                format: seed.format.to_owned(),
                bitrate: Some(seed.bitrate),
                sample_rate: Some(seed.sample_rate),
                file_size_bytes: seed.file_size_bytes,
                language_id: Some(arabic.id),
                description: Some(seed.description.to_owned()),
                is_featured: seed.is_featured,
            }),
        )
        .await?;

        if audio.tags().count().await? == 0 {
            audio.tags().attach(tags(&["audio-tag", "lessons-tag"]).await?).await?;
        }
    }

    for seed in VIDEOS {
        let book_id = optional_book_id(seed.book).await?;
        let series_id = optional_series_id(seed.series).await?;
        let base_video_id = optional_video(seed.base_video).await?.map(|video| video.id);

        let video = Video::first_or_create(
            Video::slug.eq(seed.slug),
            create!(Video::factory()
                .with_status(seed.status)
                .with_keep_priority(seed.keep_priority)
                .with_source(seed.folder, seed_timestamp(seed.file_last_modified_at)) {
                title: seed.title,
                slug: seed.slug,
                event_code: Some(seed.event_code.to_owned()),
                speaker: Some(seed.speaker.to_owned()),
                book_id,
                series_id,
                base_video_id,
                season_number: seed.season,
                episode_number: seed.episode,
                recording_hijri_year: Some(seed.hijri_year),
                duration_ms: seed.duration_ms,
                format: seed.format.to_owned(),
                bitrate: Some(seed.bitrate),
                file_size_bytes: seed.file_size_bytes,
                animated_preview_path: seed.animated_preview_path.map(str::to_owned),
                language_id: Some(arabic.id),
                description: Some(seed.description.to_owned()),
                is_featured: seed.is_featured,
            }),
        )
        .await?;

        if video.tags().count().await? == 0 {
            video.tags().attach(tags(&["video-tag", "lessons-tag"]).await?).await?;
        }
    }

    Ok(())
}

async fn seed_collections() -> laravel::Result<()> {
    let owner = User::query()
        .filter(User::email.eq("admin@admin.com"))
        .first_or_fail()
        .await?;

    for seed in COLLECTIONS {
        Collection::first_or_create(
            Collection::name.eq(seed.name),
            create!(Collection::factory() {
                name: seed.name,
                slug: Some(seed.slug.to_owned()),
                description: Some(seed.description.to_owned()),
                is_public: seed.is_public,
                user_id: Some(owner.id),
            }),
        )
        .await?;
    }

    Ok(())
}

async fn tags(slugs: &[&str]) -> laravel::Result<Vec<Tag>> {
    let mut tags = Vec::with_capacity(slugs.len());

    for slug in slugs {
        tags.push(Tag::query().filter(Tag::slug.eq(*slug)).first_or_fail().await?);
    }

    Ok(tags)
}

async fn optional_book_id(slug: Option<&str>) -> laravel::Result<Option<laravel::str::Uuid>> {
    match slug {
        Some(slug) => Ok(Some(
            Book::query().filter(Book::slug.eq(slug)).first_or_fail().await?.id,
        )),
        None => Ok(None),
    }
}

async fn optional_series_id(title: Option<&str>) -> laravel::Result<Option<laravel::str::Uuid>> {
    match title {
        Some(title) => Ok(Some(
            Series::query()
                .filter(Series::title.eq(title))
                .first_or_fail()
                .await?
                .id,
        )),
        None => Ok(None),
    }
}

async fn optional_audio(slug: Option<&str>) -> laravel::Result<Option<Audio>> {
    match slug {
        Some(slug) => Ok(Some(Audio::query().filter(Audio::slug.eq(slug)).first_or_fail().await?)),
        None => Ok(None),
    }
}

async fn optional_video(slug: Option<&str>) -> laravel::Result<Option<Video>> {
    match slug {
        Some(slug) => Ok(Some(Video::query().filter(Video::slug.eq(slug)).first_or_fail().await?)),
        None => Ok(None),
    }
}

fn seed_timestamp(value: &str) -> Timestamp {
    value.parse().expect("valid seed timestamp")
}
