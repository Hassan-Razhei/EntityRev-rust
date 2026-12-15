use app::models::{Activity, Book, User, UserRole};
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_activities(app: Application) {
    app.get("/activities").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn only_auditors_can_browse_activities(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let auditor = User::factory().with_role(UserRole::SystemAuditor).create().await?;
    let admin = User::factory().super_admin().create().await?;

    app.get("/activities").acting_as(&researcher).await.assert_status(403);
    app.get("/activities").acting_as(&auditor).await.assert_ok();
    app.get("/activities").acting_as(&admin).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn the_index_lists_activities_newest_first_and_filters_them(app: Application) -> laravel::Result<()> {
    let auditor = User::factory().with_role(UserRole::SystemAuditor).create().await?;
    let writer = User::factory().create().await?;
    let book = Book::factory().create().await?;
    let writer_name = writer.name.clone();

    Activity::factory()
        .by(&writer)
        .on_book(&book)
        .of_type("created")
        .described("First change")
        .create()
        .await?;
    Activity::factory()
        .by(&writer)
        .on_book(&book)
        .of_type("updated")
        .described("Second change")
        .create()
        .await?;

    app.get("/activities")
        .acting_as(&auditor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Activities/Index")
        .equals("activities.total", 2)
        .equals("activities.data.0.activity_type", "updated")
        .equals("activities.data.0.user.name", writer_name.as_str())
        .equals("activities.data.1.activity_type", "created");

    app.get("/activities?activity_type=created")
        .acting_as(&auditor)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("activities.total", 1)
        .equals("activities.data.0.description", "First change");

    app.get(format!("/activities?search={}", writer_name.replace(' ', "%20")))
        .acting_as(&auditor)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("activities.total", 2);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_an_activity(app: Application) -> laravel::Result<()> {
    let auditor = User::factory().with_role(UserRole::SystemAuditor).create().await?;
    let writer = User::factory().create().await?;
    let book = Book::factory().create().await?;
    let writer_name = writer.name.clone();
    let activity = Activity::factory()
        .by(&writer)
        .on_book(&book)
        .of_type("created")
        .described("Recorded change")
        .create()
        .await?;

    app.get(format!("/activities/{}", activity.id))
        .acting_as(&auditor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Activities/Show")
        .equals("activity.activity_type", "created")
        .equals("activity.description", "Recorded change")
        .equals("activity.user.name", writer_name.as_str())
        .equals("activity.entity_type", "book")
        .equals("activity.entity_id", book.id.to_string());

    Ok(())
}

#[laravel::test]
async fn activities_have_no_write_routes(app: Application) -> laravel::Result<()> {
    let auditor = User::factory().with_role(UserRole::SystemAuditor).create().await?;
    let activity = Activity::factory().create().await?;

    app.get("/activities/create")
        .acting_as(&auditor)
        .await
        .assert_status(404);
    app.post("/activities").acting_as(&auditor).await.assert_status(405);
    app.get(format!("/activities/{}/edit", activity.id))
        .acting_as(&auditor)
        .await
        .assert_status(404);
    app.delete(format!("/activities/{}", activity.id))
        .acting_as(&auditor)
        .await
        .assert_status(405);

    Ok(())
}
