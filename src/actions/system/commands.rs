use std::collections::BTreeMap;
use std::fmt::Write as _;

use laravel::foundation::Inspiring;
use serde::Serialize;

/// A console command the cockpit may run.
///
/// The variants are the entire whitelist: a request can only name one of them, so no
/// user-supplied text ever reaches a shell or a process.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SystemCommand {
    CacheClear,
    MigrateStatus,
    RouteList,
    DbSeed,
    Inspire,
}

impl SystemCommand {
    /// Every command, in the order the cockpit shows them.
    pub const ALL: [Self; 5] = [
        Self::CacheClear,
        Self::MigrateStatus,
        Self::RouteList,
        Self::DbSeed,
        Self::Inspire,
    ];

    /// The command's name, exactly as the console runs it.
    pub const fn name(self) -> &'static str {
        match self {
            Self::CacheClear => "cache:clear",
            Self::MigrateStatus => "migrate:status",
            Self::RouteList => "route:list",
            Self::DbSeed => "db:seed",
            Self::Inspire => "inspire",
        }
    }

    /// The command's Arabic title for the cockpit.
    pub const fn label(self) -> &'static str {
        match self {
            Self::CacheClear => "تفريغ ذاكرة التخزين المؤقت",
            Self::MigrateStatus => "حالة الترحيلات",
            Self::RouteList => "قائمة المسارات",
            Self::DbSeed => "بذر قاعدة البيانات",
            Self::Inspire => "اقتباس ملهم",
        }
    }

    /// Parse a request's command name, accepting only the whitelist.
    pub fn parse(name: &str) -> Option<Self> {
        match name.trim() {
            "cache:clear" => Some(Self::CacheClear),
            "migrate:status" => Some(Self::MigrateStatus),
            "route:list" => Some(Self::RouteList),
            "db:seed" => Some(Self::DbSeed),
            "inspire" => Some(Self::Inspire),
            _ => None,
        }
    }

    /// Run the command and return its real output.
    pub async fn run(self) -> laravel::Result<CommandOutput> {
        let output = match self {
            Self::CacheClear => {
                laravel::cache::flush().await?;
                "تم تفريغ ذاكرة التخزين المؤقت بنجاح.".to_owned()
            }
            Self::MigrateStatus => migration_status().await?,
            Self::RouteList => route_list(),
            Self::DbSeed => {
                crate::seeders::database().await?;
                "تم بذر قاعدة البيانات بنجاح.".to_owned()
            }
            Self::Inspire => laravel::resolve::<Inspiring>().await?.quote().to_owned(),
        };

        Ok(CommandOutput {
            command: self.name(),
            label: self.label(),
            output,
        })
    }
}

/// What a cockpit command run returns to the browser.
#[derive(Debug, Serialize)]
pub struct CommandOutput {
    pub command: &'static str,
    pub label: &'static str,
    pub output: String,
}

/// List every migration file beside the batches the database recorded.
async fn migration_status() -> laravel::Result<String> {
    let mut migrations: BTreeMap<String, (Option<i64>, bool)> = migration_files()
        .into_iter()
        .map(|name| (name, (None, false)))
        .collect();

    for (name, batch) in ran_migrations().await? {
        migrations.insert(name, (Some(batch), true));
    }

    let mut output = String::new();
    let _ = writeln!(output, "{:<52} {:<6} Status", "Migration", "Batch");
    for (name, (batch, ran)) in migrations {
        let batch = batch.map(|batch| batch.to_string()).unwrap_or_else(|| "-".to_owned());
        let status = if ran { "ran" } else { "pending" };
        let _ = writeln!(output, "{name:<52} {batch:<6} {status}");
    }

    Ok(output)
}

/// The migrations the database has run, with their batch numbers.
async fn ran_migrations() -> laravel::Result<Vec<(String, i64)>> {
    let connection = laravel::db::default_connection()?;
    if !connection.schema().has_table("migrations").await? {
        return Ok(Vec::new());
    }

    let rows = laravel::db::query!("SELECT migration, batch FROM migrations ORDER BY batch, migration")
        .select()
        .await?;

    rows.iter()
        .map(|row| Ok((row.try_get("migration")?, row.try_get("batch")?)))
        .collect()
}

/// The names of the migration files shipped with the application.
fn migration_files() -> Vec<String> {
    let directory = laravel::config().app.base_path.join("database/migrations");
    let Ok(entries) = std::fs::read_dir(directory) else {
        return Vec::new();
    };

    let mut names: Vec<String> = entries
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
        .filter_map(|entry| entry.path().file_stem().map(|stem| stem.to_string_lossy().into_owned()))
        .collect();
    names.sort();

    names
}

/// Render the application's route table, as `route:list` does.
fn route_list() -> String {
    let application = crate::create();
    let mut output = String::new();
    let _ = writeln!(output, "{:<18} {:<56} Handler", "Methods", "URI");

    for route in application.routes().iter() {
        let uri = match &route.domain {
            Some(domain) => format!("{domain}{}", route.uri),
            None => route.uri.clone(),
        };
        let _ = writeln!(output, "{:<18} {:<56} {}", route.methods.join("|"), uri, route.handler);
    }

    output
}

#[cfg(test)]
mod tests {
    use super::SystemCommand;

    #[test]
    fn only_whitelisted_names_parse() {
        for command in SystemCommand::ALL {
            assert_eq!(SystemCommand::parse(command.name()), Some(command));
        }

        assert_eq!(SystemCommand::parse(" db:seed "), Some(SystemCommand::DbSeed));
        assert_eq!(SystemCommand::parse("migrate"), None);
        assert_eq!(SystemCommand::parse("rm -rf /"), None);
        assert_eq!(SystemCommand::parse(""), None);
    }
}
