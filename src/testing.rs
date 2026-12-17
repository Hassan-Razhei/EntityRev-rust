use laravel::Application;
use laravel::foundation::ApplicationBuilder;

/// The only database the suite may run against.
const TEST_DATABASE: &str = "entity_rust_test";

/// Configure an application for tests, reading `.env.testing` or `.env` with the overrides below.
///
/// Laravel gives each test a numbered copy of the test database and rolls back its writes.
pub fn configure() -> ApplicationBuilder {
    let url = configured_database_url()
        .expect("refusing to run tests: DATABASE_URL is not configured in the environment, .env.testing, or .env");
    assert_test_database(&url);

    crate::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_env("DATABASE_URL", url)
        .with_envs(test_envs())
        .refresh_database()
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

#[cfg(test)]
mod tests {
    use super::{assert_test_database, database_name};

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
    #[should_panic(expected = "must name `entity_rust_test`")]
    fn other_databases_are_refused() {
        assert_test_database("postgres://user:secret@127.0.0.1:5432/entity_rust");
    }
}
