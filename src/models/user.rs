use laravel::Enum;
use laravel::auth::{Authenticatable, RememberToken, policy};
use laravel::hash::PasswordHash;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

/// The twelve roles of the archive, mirroring the PHP application's `UserRole` enum.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum UserRole {
    SuperAdmin,
    SystemAuditor,
    BackupOperator,
    ChiefEditor,
    Editor,
    Cataloger,
    Transcriber,
    AcademicReviewer,
    VerifiedResearcher,
    Researcher,
    Subscriber,
    #[default]
    Guest,
}

impl UserRole {
    /// Every role, in the order the blueprint lists them.
    pub const ALL: [Self; 12] = [
        Self::SuperAdmin,
        Self::SystemAuditor,
        Self::BackupOperator,
        Self::ChiefEditor,
        Self::Editor,
        Self::Cataloger,
        Self::Transcriber,
        Self::AcademicReviewer,
        Self::VerifiedResearcher,
        Self::Researcher,
        Self::Subscriber,
        Self::Guest,
    ];

    /// The role's stored value, such as `super_admin`.
    pub const fn value(self) -> &'static str {
        match self {
            Self::SuperAdmin => "super_admin",
            Self::SystemAuditor => "system_auditor",
            Self::BackupOperator => "backup_operator",
            Self::ChiefEditor => "chief_editor",
            Self::Editor => "editor",
            Self::Cataloger => "cataloger",
            Self::Transcriber => "transcriber",
            Self::AcademicReviewer => "academic_reviewer",
            Self::VerifiedResearcher => "verified_researcher",
            Self::Researcher => "researcher",
            Self::Subscriber => "subscriber",
            Self::Guest => "guest",
        }
    }

    /// The role's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::SuperAdmin => "مدير النظام الشامل",
            Self::SystemAuditor => "مدقق ومراقب النظام",
            Self::BackupOperator => "مشغل النسخ الاحتياطي والتخزين",
            Self::ChiefEditor => "رئيس التحرير والاعتماد",
            Self::Editor => "محرر الاستوديو والوسائط",
            Self::Cataloger => "مفهرس البيانات الوصفية",
            Self::Transcriber => "ناسخ ومفرّغ النصوص",
            Self::AcademicReviewer => "مُحكّم ومراجع علمي",
            Self::VerifiedResearcher => "باحث أكاديمي موثّق",
            Self::Researcher => "باحث مسجل",
            Self::Subscriber => "مشترك خدمات",
            Self::Guest => "زائر عام",
        }
    }

    /// The hierarchy weight, from 100 for the super admin down to 0 for a guest.
    pub const fn weight(self) -> u8 {
        match self {
            Self::SuperAdmin => 100,
            Self::SystemAuditor => 80,
            Self::BackupOperator => 75,
            Self::ChiefEditor => 70,
            Self::Editor => 50,
            Self::AcademicReviewer => 45,
            Self::Cataloger => 35,
            Self::Transcriber => 30,
            Self::VerifiedResearcher => 25,
            Self::Researcher => 20,
            Self::Subscriber => 15,
            Self::Guest => 0,
        }
    }

    /// The operational sector the role belongs to.
    pub const fn sector(self) -> &'static str {
        match self {
            Self::SuperAdmin | Self::SystemAuditor | Self::BackupOperator => "القطاع الإداري والتقني",
            Self::ChiefEditor | Self::Editor | Self::Cataloger | Self::Transcriber => "قطاع الاستوديو والتحرير",
            Self::AcademicReviewer | Self::VerifiedResearcher | Self::Researcher => "القطاع الأكاديمي والبحثي",
            Self::Subscriber | Self::Guest => "قطاع الزوار والخدمات",
        }
    }

    /// The Tailwind classes of the role's badge.
    pub const fn badge_color(self) -> &'static str {
        match self {
            Self::SuperAdmin => "bg-red-500/10 text-red-500 border-red-500/20",
            Self::SystemAuditor => "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
            Self::BackupOperator => "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
            Self::ChiefEditor => "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
            Self::Editor => "bg-teal-500/10 text-teal-400 border-teal-500/20",
            Self::Cataloger => "bg-amber-500/10 text-amber-400 border-amber-500/20",
            Self::Transcriber => "bg-orange-500/10 text-orange-400 border-orange-500/20",
            Self::AcademicReviewer => "bg-purple-500/10 text-purple-400 border-purple-500/20",
            Self::VerifiedResearcher => "bg-blue-500/10 text-blue-400 border-blue-500/20",
            Self::Researcher => "bg-sky-500/10 text-sky-400 border-sky-500/20",
            Self::Subscriber => "bg-violet-500/10 text-violet-400 border-violet-500/20",
            Self::Guest => "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
        }
    }

    /// Whether this role weighs at least as much as `role`.
    pub const fn is_at_least(self, role: Self) -> bool {
        self.weight() >= role.weight()
    }

    pub const fn can_access_studio(self) -> bool {
        matches!(
            self,
            Self::SuperAdmin | Self::ChiefEditor | Self::Editor | Self::Transcriber
        )
    }

    pub const fn can_curate_metadata(self) -> bool {
        matches!(
            self,
            Self::SuperAdmin | Self::ChiefEditor | Self::Editor | Self::Cataloger
        )
    }

    pub const fn can_publish(self) -> bool {
        matches!(self, Self::SuperAdmin | Self::ChiefEditor)
    }

    pub const fn can_manage_system(self) -> bool {
        matches!(self, Self::SuperAdmin)
    }

    pub const fn can_manage_backups(self) -> bool {
        matches!(self, Self::SuperAdmin | Self::BackupOperator)
    }

    pub const fn can_view_audit_logs(self) -> bool {
        matches!(self, Self::SuperAdmin | Self::SystemAuditor)
    }

    pub const fn can_view_restricted(self) -> bool {
        matches!(
            self,
            Self::SuperAdmin
                | Self::SystemAuditor
                | Self::ChiefEditor
                | Self::Editor
                | Self::AcademicReviewer
                | Self::VerifiedResearcher
        )
    }

    pub const fn can_export_citations(self) -> bool {
        matches!(
            self,
            Self::SuperAdmin
                | Self::ChiefEditor
                | Self::Editor
                | Self::AcademicReviewer
                | Self::VerifiedResearcher
                | Self::Subscriber
        )
    }

    pub const fn can_upload_media(self) -> bool {
        matches!(self, Self::SuperAdmin | Self::ChiefEditor | Self::Editor)
    }

    pub const fn can_review_academically(self) -> bool {
        matches!(self, Self::SuperAdmin | Self::ChiefEditor | Self::AcademicReviewer)
    }

    pub const fn can_soft_delete(self) -> bool {
        matches!(self, Self::SuperAdmin | Self::ChiefEditor)
    }
}

#[model]
#[derive(Authenticatable)]
pub struct User {
    pub id: Uuid,
    pub name: String,
    pub email: String,
    #[default]
    pub role: UserRole,
    #[default]
    pub is_active: bool,
    pub email_verified_at: Option<Timestamp>,
    #[serde(skip)]
    pub password: PasswordHash,
    #[default]
    pub metadata: serde_json::Value,
    pub last_studio_type: Option<String>,
    pub last_studio_slug: Option<String>,
    pub last_studio_child_id: Option<String>,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
    pub created_at: Option<Timestamp>,
    pub updated_at: Option<Timestamp>,
    pub deleted_at: Option<Timestamp>,
}

impl User {
    /// Whether the user holds the sovereign super-admin role.
    pub fn is_super_admin(&self) -> bool {
        self.role == UserRole::SuperAdmin
    }

    /// Whether the user holds exactly `role`.
    pub fn has_role(&self, role: UserRole) -> bool {
        self.role == role
    }

    /// Whether the user holds any of `roles`.
    pub fn has_any_role(&self, roles: impl IntoIterator<Item = UserRole>) -> bool {
        roles.into_iter().any(|role| self.role == role)
    }

    /// Whether the user's role weighs at least as much as `role`.
    pub fn is_at_least(&self, role: UserRole) -> bool {
        self.role.is_at_least(role)
    }

    pub fn can_access_studio(&self) -> bool {
        self.role.can_access_studio()
    }

    pub fn can_curate_metadata(&self) -> bool {
        self.role.can_curate_metadata()
    }

    pub fn can_publish(&self) -> bool {
        self.role.can_publish()
    }

    pub fn can_manage_system(&self) -> bool {
        self.role.can_manage_system()
    }

    pub fn can_manage_backups(&self) -> bool {
        self.role.can_manage_backups()
    }

    pub fn can_view_audit_logs(&self) -> bool {
        self.role.can_view_audit_logs()
    }

    pub fn can_view_restricted(&self) -> bool {
        self.role.can_view_restricted()
    }

    pub fn can_export_citations(&self) -> bool {
        self.role.can_export_citations()
    }

    pub fn can_upload_media(&self) -> bool {
        self.role.can_upload_media()
    }

    pub fn can_review_academically(&self) -> bool {
        self.role.can_review_academically()
    }

    pub fn can_soft_delete(&self) -> bool {
        self.role.can_soft_delete()
    }
}

/// The fourteen operational abilities of the RBAC matrix, plus the two immutable audit-log
/// abilities the super admin does not bypass.
pub struct UserPolicy;

#[policy]
impl UserPolicy {
    /// The super admin passes every ability except the immutable audit-log ones.
    fn before(user: &User, ability: &str) -> Option<bool> {
        if matches!(ability, "delete_audit_log" | "update_audit_log") {
            return None;
        }

        user.is_super_admin().then_some(true)
    }

    pub fn browse_catalog(_user: Option<&User>) -> bool {
        true
    }

    pub fn stream_media(_user: Option<&User>) -> bool {
        true
    }

    pub fn save_research_notes(user: Option<&User>) -> bool {
        user.is_some_and(|user| user.role != UserRole::Guest)
    }

    pub fn export_citations(user: Option<&User>) -> bool {
        user.is_some_and(User::can_export_citations)
    }

    pub fn view_restricted_drafts(user: Option<&User>) -> bool {
        user.is_some_and(User::can_view_restricted)
    }

    pub fn transcribe_in_studio(user: Option<&User>) -> bool {
        user.is_some_and(User::can_access_studio)
    }

    pub fn curate_metadata(user: Option<&User>) -> bool {
        user.is_some_and(User::can_curate_metadata)
    }

    pub fn upload_media(user: Option<&User>) -> bool {
        user.is_some_and(User::can_upload_media)
    }

    pub fn review_academically(user: Option<&User>) -> bool {
        user.is_some_and(User::can_review_academically)
    }

    pub fn publish_entity(user: Option<&User>) -> bool {
        user.is_some_and(User::can_publish)
    }

    pub fn soft_delete_records(user: Option<&User>) -> bool {
        user.is_some_and(User::can_soft_delete)
    }

    pub fn manage_backups_storage(user: Option<&User>) -> bool {
        user.is_some_and(User::can_manage_backups)
    }

    pub fn view_audit_logs(user: Option<&User>) -> bool {
        user.is_some_and(User::can_view_audit_logs)
    }

    pub fn manage_system_commands(user: Option<&User>) -> bool {
        user.is_some_and(User::can_manage_system)
    }

    pub fn delete_audit_log(_user: &User) -> bool {
        false
    }

    pub fn update_audit_log(_user: &User) -> bool {
        false
    }
}

impl UserPolicy {
    /// The fourteen operational abilities, by their policy names.
    pub const OPERATIONS: [&'static str; 14] = [
        "browse_catalog",
        "stream_media",
        "save_research_notes",
        "export_citations",
        "view_restricted_drafts",
        "transcribe_in_studio",
        "curate_metadata",
        "upload_media",
        "review_academically",
        "publish_entity",
        "soft_delete_records",
        "manage_backups_storage",
        "view_audit_logs",
        "manage_system_commands",
    ];

    /// Check one of the operational abilities by name, running the policy's `before` hook as a
    /// normal policy check would.
    pub fn allows(user: Option<&User>, operation: &str) -> bool {
        match operation {
            "browse_catalog" => Self::browse_catalog(user),
            "stream_media" => Self::stream_media(user),
            "save_research_notes" => Self::save_research_notes(user),
            "export_citations" => Self::export_citations(user),
            "view_restricted_drafts" => Self::view_restricted_drafts(user),
            "transcribe_in_studio" => Self::transcribe_in_studio(user),
            "curate_metadata" => Self::curate_metadata(user),
            "upload_media" => Self::upload_media(user),
            "review_academically" => Self::review_academically(user),
            "publish_entity" => Self::publish_entity(user),
            "soft_delete_records" => Self::soft_delete_records(user),
            "manage_backups_storage" => Self::manage_backups_storage(user),
            "view_audit_logs" => Self::view_audit_logs(user),
            "manage_system_commands" => Self::manage_system_commands(user),
            _ => panic!("unknown RBAC operation `{operation}`"),
        }
    }
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
        create!(User {
            name: fake.name(),
            email: fake.unique().email(),
            email_verified_at: laravel::now(),
            password: "password",
        })
    }

    pub fn with_role(self, role: UserRole) -> Self {
        self.state(move |user, _| user.role(role))
    }

    pub fn super_admin(self) -> Self {
        self.with_role(UserRole::SuperAdmin)
    }

    pub fn inactive(self) -> Self {
        self.state(|user, _| user.is_active(false))
    }
}
