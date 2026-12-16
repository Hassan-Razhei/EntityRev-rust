use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::User;

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;

        let auth = match user {
            Some(user) => {
                let role = user.role;

                json!({
                    "user": {
                        "id": user.id,
                        "name": user.name,
                        "email": user.email,
                        "role": role.value(),
                        "role_label": role.label(),
                        "role_weight": role.weight(),
                        "badge_color": role.badge_color(),
                        "is_active": user.is_active,
                        "can": {
                            "access_studio": role.can_access_studio(),
                            "curate_metadata": role.can_curate_metadata(),
                            "publish": role.can_publish(),
                            "system_commands": role.can_manage_system(),
                            "manage_backups": role.can_manage_backups(),
                            "view_audit_logs": role.can_view_audit_logs(),
                            "view_restricted": role.can_view_restricted(),
                            "soft_delete": role.can_soft_delete(),
                            "force_delete": role.can_manage_system(),
                        },
                    },
                })
            }
            None => json!({ "user": null }),
        };

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            auth => auth,
        })
    }

    fn configure(&self, config: inertia::Config) -> inertia::Config {
        config.encrypt_history(true)
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
