use laravel::prelude::*;

use crate::actions::system::{self, commands::SystemCommand};
use crate::models::User;

#[laravel::input]
#[validate(authenticated)]
pub struct RunCommand {
    #[validate(
        required.message("حقل الأمر مطلوب."),
        max_length(100).message("اسم الأمر طويل جداً."),
        label = "الأمر",
    )]
    pub command: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ListFiles {
    #[validate(max_length(4096).message("المسار طويل جداً."), label = "المسار")]
    pub path: Option<String>,
}

/// Run one whitelisted maintenance command and return its real output.
pub async fn run_command(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<RunCommand>,
) -> laravel::Result<Json<system::commands::CommandOutput>> {
    ensure_system_admin(&user)?;

    let Some(command) = SystemCommand::parse(&input.command) else {
        laravel::abort!(
            422,
            "الأمر المطلوب غير مسموح به. اختر أحد الأوامر المعتمدة في وحدة الأوامر."
        );
    };

    if matches!(command, SystemCommand::DbSeed) && !matches!(laravel::config().app.env.as_str(), "local" | "testing") {
        laravel::abort!(403, "أمر بذر قاعدة البيانات متاح في بيئة التطوير/الاختبار فقط.");
    }

    match command.run().await {
        Ok(output) => Ok(Json(output)),
        Err(error) => {
            tracing::error!(%error, command = command.name(), "system command failed");
            laravel::abort!(500, "تعذر تنفيذ الأمر. راجع سجلات النظام لمزيد من التفاصيل.");
        }
    }
}

/// List a directory inside the storage sandbox for the cockpit file browser.
pub async fn list_files(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<ListFiles>,
) -> laravel::Result<Json<system::DirectoryListing>> {
    ensure_system_admin(&user)?;

    Ok(Json(system::list_directory(input.path.as_deref().unwrap_or_default())?))
}

/// The route group already requires the role; keep the check beside the handler too.
fn ensure_system_admin(user: &User) -> laravel::Result<()> {
    if !user.can_manage_system() {
        laravel::abort!(403, "عذراً، هذه العملية متاحة لمدير النظام الشامل فقط.");
    }

    Ok(())
}
