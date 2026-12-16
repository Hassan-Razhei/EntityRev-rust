use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::Valid;

use crate::models::User;

pub async fn show() -> Page {
    inertia::render(
        "Auth/Register",
        props! {
            register_url => "/register",
            login_url => "/login",
        },
    )
}

#[laravel::input(fills = User)]
#[validate(anyone)]
pub struct RegisterForm {
    #[validate(required, max_length(255))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(255), unique(User::email))]
    pub email: String,
    #[validate(required, password, confirmed)]
    pub password: Password,
}

pub async fn store(auth: Auth<User>, Valid(form): Valid<RegisterForm>) -> laravel::Result<Redirect> {
    let user = create!(User { ..&form }).await?;

    auth.login(&user).await?;

    Ok(Redirect::to("/dashboard"))
}
