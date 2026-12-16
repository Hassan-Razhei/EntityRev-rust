use app::models::{User, UserPolicy, UserRole};
use laravel::testing::prelude::*;

#[laravel::test]
fn the_twelve_roles_match_the_blueprint() {
    assert_eq!(UserRole::ALL.len(), 12);

    let values: Vec<&str> = UserRole::ALL.iter().map(|role| role.value()).collect();
    let expected = [
        "super_admin",
        "system_auditor",
        "backup_operator",
        "chief_editor",
        "editor",
        "cataloger",
        "transcriber",
        "academic_reviewer",
        "verified_researcher",
        "researcher",
        "subscriber",
        "guest",
    ];

    assert_eq!(values, expected);
}

#[laravel::test]
fn the_roles_keep_their_hierarchy_weights() {
    let weights = [
        (UserRole::SuperAdmin, 100),
        (UserRole::SystemAuditor, 80),
        (UserRole::BackupOperator, 75),
        (UserRole::ChiefEditor, 70),
        (UserRole::Editor, 50),
        (UserRole::AcademicReviewer, 45),
        (UserRole::Cataloger, 35),
        (UserRole::Transcriber, 30),
        (UserRole::VerifiedResearcher, 25),
        (UserRole::Researcher, 20),
        (UserRole::Subscriber, 15),
        (UserRole::Guest, 0),
    ];

    for (role, weight) in weights {
        assert_eq!(role.weight(), weight, "wrong weight for {}", role.value());
    }

    assert!(UserRole::SuperAdmin.is_at_least(UserRole::Editor));
    assert!(UserRole::ChiefEditor.is_at_least(UserRole::Cataloger));
    assert!(!UserRole::Guest.is_at_least(UserRole::Researcher));
    assert!(!UserRole::Researcher.is_at_least(UserRole::VerifiedResearcher));
}

#[laravel::test]
fn each_role_has_its_label_sector_and_badge() {
    for role in UserRole::ALL {
        assert!(!role.label().is_empty(), "{} has no label", role.value());
        assert!(!role.sector().is_empty(), "{} has no sector", role.value());
        assert!(!role.badge_color().is_empty(), "{} has no badge", role.value());
    }

    assert_eq!(UserRole::SuperAdmin.label(), "مدير النظام الشامل");
    assert_eq!(UserRole::Guest.label(), "زائر عام");
    assert_eq!(UserRole::Editor.sector(), "قطاع الاستوديو والتحرير");
    assert_eq!(UserRole::Researcher.sector(), "القطاع الأكاديمي والبحثي");
}

#[laravel::test]
fn the_role_capabilities_follow_the_blueprint() {
    for role in UserRole::ALL {
        let studio = [
            UserRole::SuperAdmin,
            UserRole::ChiefEditor,
            UserRole::Editor,
            UserRole::Transcriber,
        ];
        let curators = [
            UserRole::SuperAdmin,
            UserRole::ChiefEditor,
            UserRole::Editor,
            UserRole::Cataloger,
        ];
        let publishers = [UserRole::SuperAdmin, UserRole::ChiefEditor];

        assert_eq!(
            role.can_access_studio(),
            studio.contains(&role),
            "studio for {}",
            role.value()
        );
        assert_eq!(
            role.can_curate_metadata(),
            curators.contains(&role),
            "curation for {}",
            role.value()
        );
        assert_eq!(
            role.can_publish(),
            publishers.contains(&role),
            "publish for {}",
            role.value()
        );
        assert_eq!(role.can_manage_system(), role == UserRole::SuperAdmin);
    }
}

#[laravel::test]
async fn the_user_model_exposes_the_role_helpers(_app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    let guest = User::factory().with_role(UserRole::Guest).create().await?;

    assert!(admin.is_super_admin());
    assert!(!editor.is_super_admin());
    assert!(editor.has_role(UserRole::Editor));
    assert!(editor.has_any_role([UserRole::Cataloger, UserRole::Editor, UserRole::Transcriber]));
    assert!(!editor.has_role(UserRole::ChiefEditor));
    assert!(editor.is_at_least(UserRole::Researcher));
    assert!(!guest.is_at_least(UserRole::Researcher));
    assert!(editor.can_access_studio());
    assert!(!guest.can_access_studio());

    let json = serde_json::to_value(&admin).expect("a user serializes");
    assert!(json.get("password").is_none());
    assert!(json.get("remember_token").is_none());

    Ok(())
}

#[laravel::test]
async fn the_fourteen_operations_match_the_168_checkpoint_matrix(_app: Application) -> laravel::Result<()> {
    for role in UserRole::ALL {
        let user = match role {
            UserRole::Guest => None,
            _ => Some(User::factory().with_role(role).create().await?),
        };

        for operation in UserPolicy::OPERATIONS {
            let expected = expected_decision(role, operation);
            assert_eq!(
                UserPolicy::allows(user.as_ref(), operation),
                expected,
                "[{}] should {} `{operation}`",
                role.value(),
                if expected { "allow" } else { "deny" },
            );
        }
    }

    Ok(())
}

#[laravel::test]
async fn the_audit_log_abilities_are_immune_to_the_super_admin_bypass(_app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let editor = User::factory().with_role(UserRole::Editor).create().await?;

    assert!(!UserPolicy::delete_audit_log(&admin));
    assert!(!UserPolicy::update_audit_log(&admin));
    assert!(!UserPolicy::delete_audit_log(&editor));
    assert!(!UserPolicy::update_audit_log(&editor));

    // Every operational ability still yields to the super admin.
    for operation in UserPolicy::OPERATIONS {
        assert!(
            UserPolicy::allows(Some(&admin), operation),
            "super admin denied `{operation}`"
        );
    }

    Ok(())
}

#[laravel::test]
async fn inertia_shares_the_sanitized_authenticated_user(app: Application) -> laravel::Result<()> {
    let user = User::factory().super_admin().create().await?;

    let response = app.get("/search").acting_as(&user).await;
    response
        .assert_ok()
        .assert_inertia()
        .component("Search/Index")
        .equals("auth.user.id", user.id.to_string())
        .equals("auth.user.name", &user.name)
        .equals("auth.user.email", &user.email)
        .equals("auth.user.role", "super_admin")
        .equals("auth.user.role_label", "مدير النظام الشامل")
        .equals("auth.user.role_weight", 100)
        .equals("auth.user.badge_color", "bg-red-500/10 text-red-500 border-red-500/20")
        .equals("auth.user.is_active", true)
        .missing("auth.user.password")
        .missing("auth.user.remember_token");

    Ok(())
}

#[laravel::test]
async fn inertia_shares_null_auth_for_guests(app: Application) {
    app.get("/login")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Login")
        .equals("auth.user", serde_json::Value::Null);
}

#[laravel::test]
async fn inertia_shares_the_exact_capabilities_of_every_role(app: Application) -> laravel::Result<()> {
    for role in UserRole::ALL {
        let user = User::factory().with_role(role).create().await?;

        let response = app.get("/search").acting_as(&user).await;
        response
            .assert_ok()
            .assert_inertia()
            .equals("auth.user.role", role.value())
            .equals("auth.user.can.access_studio", role.can_access_studio())
            .equals("auth.user.can.curate_metadata", role.can_curate_metadata())
            .equals("auth.user.can.publish", role.can_publish())
            .equals("auth.user.can.system_commands", role.can_manage_system())
            .equals("auth.user.can.manage_backups", role.can_manage_backups())
            .equals("auth.user.can.view_audit_logs", role.can_view_audit_logs())
            .equals("auth.user.can.view_restricted", role.can_view_restricted())
            .equals("auth.user.can.soft_delete", role.can_soft_delete())
            .equals("auth.user.can.force_delete", role.can_manage_system());
    }

    Ok(())
}

#[laravel::test]
async fn a_factory_user_starts_as_an_active_guest(_app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    assert_eq!(user.role, UserRole::Guest);
    assert!(user.is_active);
    assert!(user.email_verified_at.is_some());

    Ok(())
}

/// The blueprint's decision for one role and operational ability, independent of the role
/// helper methods.
fn expected_decision(role: UserRole, operation: &str) -> bool {
    use UserRole::{
        AcademicReviewer, BackupOperator, Cataloger, ChiefEditor, Editor, Guest, Subscriber, SuperAdmin, SystemAuditor,
        Transcriber, VerifiedResearcher,
    };

    match operation {
        "browse_catalog" | "stream_media" => true,
        "save_research_notes" => role != Guest,
        "export_citations" => matches!(
            role,
            SuperAdmin | ChiefEditor | Editor | AcademicReviewer | VerifiedResearcher | Subscriber
        ),
        "view_restricted_drafts" => matches!(
            role,
            SuperAdmin | SystemAuditor | ChiefEditor | Editor | AcademicReviewer | VerifiedResearcher
        ),
        "transcribe_in_studio" => matches!(role, SuperAdmin | ChiefEditor | Editor | Transcriber),
        "curate_metadata" => matches!(role, SuperAdmin | ChiefEditor | Editor | Cataloger),
        "upload_media" => matches!(role, SuperAdmin | ChiefEditor | Editor),
        "review_academically" => matches!(role, SuperAdmin | ChiefEditor | AcademicReviewer),
        "publish_entity" => matches!(role, SuperAdmin | ChiefEditor),
        "soft_delete_records" => matches!(role, SuperAdmin | ChiefEditor),
        "manage_backups_storage" => matches!(role, SuperAdmin | BackupOperator),
        "view_audit_logs" => matches!(role, SuperAdmin | SystemAuditor),
        "manage_system_commands" => matches!(role, SuperAdmin),
        _ => panic!("unknown operation `{operation}`"),
    }
}
