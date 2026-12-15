use laravel::inertia::{self, Page, props};

pub async fn show() -> Page {
    inertia::render(
        "Auth/Login",
        props! {
            login_url => "/login",
            status => Option::<String>::None,
        },
    )
}
