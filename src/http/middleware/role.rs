use laravel::auth::Auth;
use laravel::http::{IntoResponse, Next, Redirect, Request, Response, middleware};

use crate::models::User;

/// Let through only users whose role is one of the comma-separated `roles`.
#[middleware]
pub async fn ensure_user_has_role(
    auth: Auth<User>,
    request: Request,
    next: Next,
    roles: &'static str,
) -> laravel::Result<Response> {
    let Some(user) = auth.user().await? else {
        if request.wants_json() {
            laravel::abort!(401, "يجب تسجيل الدخول أولاً للوصول إلى هذا القسم.");
        }

        return Ok(Redirect::to("/login").into_response());
    };

    let allowed = roles
        .split(',')
        .map(str::trim)
        .filter(|role| !role.is_empty())
        .any(|role| role == user.role.value());

    if !allowed {
        laravel::abort!(
            403,
            "عذراً، ليس لديك الصلاحية الكافية للوصول إلى هذا القسم. رتبتك الحالية هي: {}.",
            user.role.label()
        );
    }

    Ok(next.run(request).await)
}
