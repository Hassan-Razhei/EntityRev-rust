use laravel::auth::Auth;
use laravel::http::{Next, Request, Response, middleware};

use crate::models::User;

/// Reject authenticated accounts that an administrator has frozen.
///
/// Logging out invalidates the session and regenerates its token, so a frozen account can't keep
/// using the session it had.
#[middleware]
pub async fn ensure_user_is_active(auth: Auth<User>, request: Request, next: Next) -> laravel::Result<Response> {
    if auth.user().await?.is_some_and(|user| !user.is_active) {
        auth.logout().await?;

        laravel::abort!(
            403,
            "تم تجميد هذا الحساب من قبل إدارة المنظومة. يرجى مراجعة إدارة الأرشيف."
        );
    }

    Ok(next.run(request).await)
}
