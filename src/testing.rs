use std::fs::{File, OpenOptions};

use laravel::Application;
use laravel::config::database::{ConnectionConfig, Database};
use laravel::db::{self, AssertSqlSafe, DatabaseManager};
use laravel::foundation::ApplicationBuilder;
use laravel::testing::MakesConsoleRequests;

/// The only database the suite may run against.
const TEST_DATABASE: &str = "entity_rust_test";

/// Configure an application for tests, reading `.env.testing` or `.env` with the overrides below.
///
/// The test database is prepared once per run and borrowed by one test at a time: a file lock
/// keeps parallel tests (and separate `cargo test` processes) from sharing it, and each test
/// starts from an empty set of application tables. See [`DatabaseLock`].
pub fn configure() -> ApplicationBuilder {
    let url = configured_database_url()
        .expect("refusing to run tests: DATABASE_URL is not configured in the environment, .env.testing, or .env");
    assert_test_database(&url);

    let lock = DatabaseLock::acquire();
    prepare_database(&url);

    crate::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs(test_envs())
        .with_services(move |app| {
            app.instance(lock);
        })
}

/// Create a fresh application for tests. See [`configure`] for the setup it performs.
pub fn create() -> Application {
    configure().create()
}

/// The environment overrides every test application runs with.
fn test_envs() -> [(&'static str, &'static str); 14] {
    [
        ("APP_ENV", "testing"),
        ("APP_DEBUG", "true"),
        ("BCRYPT_ROUNDS", "4"),
        ("BROADCAST_CONNECTION", "discard"),
        ("CACHE_STORE", "memory"),
        ("FEATURE_STORE", "memory"),
        ("INERTIA_SSR", "false"),
        ("MAIL_MAILER", "log"),
        ("OTEL_SDK_DISABLED", "true"),
        ("QUEUE_CONNECTION", "sync"),
        ("SEARCH_ENGINE", "database"),
        ("SESSION_DRIVER", "memory"),
        ("SMS_SENDER", "log"),
        ("WORKFLOW_STORE", "memory"),
    ]
}

/// Refuse to run the suite against anything but the dedicated test database.
fn assert_test_database(url: &str) {
    let name = database_name(url);

    assert!(
        name == TEST_DATABASE,
        "refusing to run tests: DATABASE_URL must name `{TEST_DATABASE}`, found `{name}`"
    );
}

/// The database name at the end of a connection URL, without its query string.
fn database_name(url: &str) -> &str {
    url.rsplit('/')
        .next()
        .unwrap_or_default()
        .split(['?', '#'])
        .next()
        .unwrap_or_default()
}

/// The same server and credentials, connecting to the maintenance database.
///
/// Only the database segment changes, so a query string such as `?sslmode=disable` stays.
fn maintenance_url(url: &str) -> String {
    let (path, query) = match url.split_once('?') {
        Some((path, query)) => (path, format!("?{query}")),
        None => (url, String::new()),
    };
    let Some((prefix, _)) = path.rsplit_once('/') else {
        return format!("postgres{query}");
    };

    format!("{prefix}/postgres{query}")
}

fn configured_database_url() -> Option<String> {
    if let Ok(url) = std::env::var("DATABASE_URL")
        && !url.is_empty()
    {
        return Some(url);
    }

    for file in [".env.testing", ".env"] {
        let Ok(contents) = std::fs::read_to_string(file) else {
            continue;
        };
        for line in contents.lines() {
            let Some(value) = line.trim().strip_prefix("DATABASE_URL=") else {
                continue;
            };
            let value = value.trim().trim_matches(['"', '\'']);
            if !value.is_empty() {
                return Some(value.to_owned());
            }
        }
    }

    None
}

/// A cross-thread and cross-process lock on the single test database.
///
/// The lock lives in the application's container, so it is held for as long as any clone of the
/// test application is alive, and released when the test ends. Because the whole suite shares one
/// database, tests run one at a time rather than each getting a copy.
struct DatabaseLock {
    _file: File,
}

impl DatabaseLock {
    fn acquire() -> Self {
        let path = std::env::temp_dir().join("entityrev-rust-test-database.lock");
        let file = OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(&path)
            .unwrap_or_else(|error| panic!("couldn't open the test database lock `{}`: {error}", path.display()));

        file.lock()
            .unwrap_or_else(|error| panic!("couldn't lock the test database `{}`: {error}", path.display()));

        Self { _file: file }
    }
}

/// Create the test database when it's missing, migrate it, and empty its application tables.
///
/// Runs on a helper thread with its own runtime: `create` is called inside the test's runtime, and
/// blocking on another runtime there would deadlock.
fn prepare_database(url: &str) {
    let url = url.to_owned();

    std::thread::spawn(move || {
        laravel::testing::__run(async move {
            let manager = DatabaseManager::new(&Database::default(), env!("CARGO_MANIFEST_DIR"));
            let server = manager
                .connect(ConnectionConfig::new(maintenance_url(&url)))
                .expect("the maintenance connection is configured");
            let exists = db::query!(
                server,
                "SELECT COUNT(*) FROM pg_database WHERE datname = {TEST_DATABASE}"
            )
            .scalar::<i64>()
            .await
            .expect("the database server is reachable");
            if exists == Some(0) {
                server
                    .query(AssertSqlSafe(format!("CREATE DATABASE \"{TEST_DATABASE}\"")))
                    .statement()
                    .await
                    .expect("the test database can be created");
            }
            server.close().await;

            let app = crate::configure()
                .for_testing(env!("CARGO_MANIFEST_DIR"))
                .with_envs(test_envs())
                .create();
            app.command("migrate --force").await.assert_successful();

            truncate_application_tables(&manager, &url).await;
        });
    })
    .join()
    .expect("preparing the test database failed");
}

/// Empty every application table, keeping the `migrations` bookkeeping so the schema isn't
/// reloaded for each test.
async fn truncate_application_tables(manager: &DatabaseManager, url: &str) {
    let connection = manager
        .connect(ConnectionConfig::new(url.to_owned()))
        .expect("the test connection is configured");
    let tables = db::query!(
        connection,
        "SELECT table_name FROM information_schema.tables \
         WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'migrations'"
    )
    .select()
    .await
    .expect("the application tables can be listed");

    let names: Vec<String> = tables
        .iter()
        .map(|row| row.try_get("table_name"))
        .collect::<laravel::Result<_>>()
        .expect("each table has a name");

    if !names.is_empty() {
        let list = names
            .iter()
            .map(|name| format!("\"{}\"", name.replace('"', "\"\"")))
            .collect::<Vec<_>>()
            .join(", ");
        connection
            .query(AssertSqlSafe(format!("TRUNCATE TABLE {list} RESTART IDENTITY CASCADE")))
            .statement()
            .await
            .expect("the application tables can be truncated");
    }

    connection.close().await;
}

#[cfg(test)]
mod tests {
    use super::{assert_test_database, database_name, maintenance_url};

    #[test]
    fn the_database_name_comes_from_the_url_path() {
        assert_eq!(
            database_name("postgres://user:secret@127.0.0.1:5432/entity_rust_test"),
            "entity_rust_test"
        );
        assert_eq!(
            database_name("postgres://user:secret@127.0.0.1:5432/entity_rust_test?sslmode=disable"),
            "entity_rust_test"
        );
    }

    #[test]
    fn the_maintenance_url_keeps_the_server_and_credentials() {
        assert_eq!(
            maintenance_url("postgres://user:secret@127.0.0.1:5432/entity_rust_test?sslmode=disable"),
            "postgres://user:secret@127.0.0.1:5432/postgres?sslmode=disable"
        );
    }

    #[test]
    #[should_panic(expected = "must name `entity_rust_test`")]
    fn other_databases_are_refused() {
        assert_test_database("postgres://user:secret@127.0.0.1:5432/entity_rust");
    }
}
