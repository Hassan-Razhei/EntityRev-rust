use laravel::auth::Authenticated;
use laravel::prelude::*;

use crate::http::handlers::authors;
use crate::models::{Author, User};

pub async fn destroy(user: Authenticated<User>, author: Author) -> laravel::Result<Redirect> {
    if !user.is_super_admin() {
        laravel::abort!(403, "الحذف النهائي متاح للمدير العام فقط.");
    }

    author.delete().await?;

    Ok(redirect!(authors::index).with("status", "تم حذف المؤلف نهائياً بنجاح"))
}
