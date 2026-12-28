use app::models::{Book, ContentNode, Note, NoteHighlightColor, StudioEntityType, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_notes(app: Application) {
    app.get("/notes").await.assert_redirect_to("/login");
    app.post("/notes")
        .form([("content", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn private_notes_are_visible_to_their_owner_and_the_super_admin_only(app: Application) -> laravel::Result<()> {
    let owner = User::factory().with_role(UserRole::Researcher).create().await?;
    let other = User::factory().with_role(UserRole::Researcher).create().await?;
    let admin = User::factory().super_admin().create().await?;
    let book = Book::factory().create().await?;

    Note::factory()
        .written_by(&owner)
        .on_book(&book)
        .with_content("Secret")
        .private()
        .create()
        .await?;
    Note::factory()
        .written_by(&other)
        .on_book(&book)
        .with_content("Public")
        .public()
        .create()
        .await?;

    app.get("/notes")
        .acting_as(&other)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("notes.total", 1)
        .equals("notes.data.0.content", "Public");

    app.get("/notes")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("notes.total", 2);

    app.get("/notes")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("notes.total", 2);

    Ok(())
}

#[laravel::test]
async fn a_researcher_can_open_the_create_form(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Book::factory().create().await?;

    app.get("/notes/create")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Notes/Create")
        .equals("colors.0.value", "yellow");

    Ok(())
}

#[laravel::test]
async fn a_user_can_create_a_note_as_themselves(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let other = User::factory().create().await?;
    let book = Book::factory().create().await?;
    let entity_id = book.id.to_string();
    let other_id = other.id.to_string();

    let response = app
        .post("/notes")
        .acting_as(&user)
        .form([
            ("content", "Read this"),
            ("entity_type", "book"),
            ("entity_id", entity_id.as_str()),
            ("user_id", other_id.as_str()),
            ("highlight_color", "green"),
        ])
        .await;

    let note = Note::first_where(Note::content.eq("Read this"))
        .await?
        .expect("the note was stored");

    response.assert_redirect_to(format!("/notes/{}", note.id));
    assert_eq!(note.user_id, user.id);
    assert_eq!(note.entity_id, book.id);
    assert_eq!(note.highlight_color, NoteHighlightColor::Green);
    assert!(note.is_private);

    Ok(())
}

#[laravel::test]
async fn a_note_may_point_at_a_content_node(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let entity_id = book.id.to_string();
    let node_id = node.id.to_string();

    app.post("/notes")
        .acting_as(&user)
        .form([
            ("content", "Anchored"),
            ("entity_type", "book"),
            ("entity_id", entity_id.as_str()),
            ("node_id", node_id.as_str()),
        ])
        .await
        .assert_redirect();

    let note = Note::first_where(Note::content.eq("Anchored"))
        .await?
        .expect("the note was stored");
    assert_eq!(note.node_id, Some(node.id));

    Ok(())
}

#[laravel::test]
async fn creating_a_note_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let book = Book::factory().create().await?;
    let entity_id = book.id.to_string();
    let missing_id = laravel::str::Uuid::from_u128(1).to_string();

    app.post("/notes")
        .acting_as(&user)
        .form([
            ("content", ""),
            ("entity_type", "book"),
            ("entity_id", entity_id.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["content"]);

    app.post("/notes")
        .acting_as(&user)
        .form([
            ("content", "Hello"),
            ("entity_type", "book"),
            ("entity_id", entity_id.as_str()),
            ("highlight_color", "rainbow"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["highlight_color"]);

    app.post("/notes")
        .acting_as(&user)
        .form([
            ("content", "Hello"),
            ("entity_type", "book"),
            ("entity_id", entity_id.as_str()),
            ("node_id", missing_id.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["node_id"]);

    Ok(())
}

#[laravel::test]
async fn the_index_filters_notes_by_content_and_color(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let book = Book::factory().create().await?;
    Note::factory()
        .written_by(&user)
        .on_book(&book)
        .with_content("Alpha")
        .colored(NoteHighlightColor::Blue)
        .create()
        .await?;
    Note::factory()
        .written_by(&user)
        .on_book(&book)
        .with_content("Beta")
        .colored(NoteHighlightColor::Pink)
        .create()
        .await?;

    app.get("/notes?q=Alpha")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("notes.total", 1)
        .equals("notes.data.0.content", "Alpha");

    app.get("/notes?highlight_color=pink")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("notes.total", 1)
        .equals("notes.data.0.content", "Beta");

    Ok(())
}

#[laravel::test]
async fn a_private_note_is_hidden_from_other_users(app: Application) -> laravel::Result<()> {
    let owner = User::factory().create().await?;
    let other = User::factory().create().await?;
    let note = Note::factory().written_by(&owner).private().create().await?;

    app.get(format!("/notes/{}", note.id))
        .acting_as(&other)
        .await
        .assert_status(404);

    app.get(format!("/notes/{}", note.id))
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Notes/Show");

    Ok(())
}

#[laravel::test]
async fn only_the_owner_can_change_a_note(app: Application) -> laravel::Result<()> {
    let owner = User::factory().create().await?;
    let other = User::factory().with_role(UserRole::Editor).create().await?;
    let note = Note::factory().written_by(&owner).create().await?;
    let uri = format!("/notes/{}", note.id);

    app.get(format!("{uri}/edit"))
        .acting_as(&other)
        .await
        .assert_status(403);
    app.patch(&uri)
        .acting_as(&other)
        .form([("content", "Hacked")])
        .await
        .assert_status(403);
    app.delete(&uri).acting_as(&other).await.assert_status(403);

    app.patch(&uri)
        .acting_as(&owner)
        .form([("content", "Mine"), ("highlight_color", "purple")])
        .await
        .assert_redirect_to(&uri);

    let updated = Note::find_or_fail(note.id).await?;
    assert_eq!(updated.content, "Mine");
    assert_eq!(updated.highlight_color, NoteHighlightColor::Purple);

    Ok(())
}

#[laravel::test]
async fn the_owner_can_soft_delete_a_note(app: Application) -> laravel::Result<()> {
    let owner = User::factory().create().await?;
    let note = Note::factory().written_by(&owner).create().await?;

    app.delete(format!("/notes/{}", note.id))
        .acting_as(&owner)
        .await
        .assert_redirect_to("/notes");

    let deleted = Note::find_or_fail(note.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/notes/{}", note.id))
        .acting_as(&owner)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn the_super_admin_can_moderate_any_note(app: Application) -> laravel::Result<()> {
    let owner = User::factory().create().await?;
    let admin = User::factory().super_admin().create().await?;
    let note = Note::factory().written_by(&owner).create().await?;

    app.delete(format!("/notes/{}", note.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/notes");

    assert!(Note::find_or_fail(note.id).await?.deleted_at.is_some());

    Ok(())
}

#[laravel::test]
async fn notes_on_restricted_entities_are_hidden_and_redacted_without_clearance(
    app: Application,
) -> laravel::Result<()> {
    let mut book = Book::factory().titled("Restricted target").create().await?;
    update!(book { is_restricted: true }).await?;
    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let note = Note::factory()
        .written_by(&verified)
        .on_book(&book)
        .with_content("Restricted note")
        .public()
        .create()
        .await?;

    app.get("/notes")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("notes.total", 0);
    app.get("/notes")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("notes.total", 1)
        .equals("notes.data.0.entity.title", "Restricted target")
        .missing("notes.data.0.entity.slug");

    app.get(format!("/notes/{}", note.id))
        .acting_as(&researcher)
        .await
        .assert_status(404);
    app.get(format!("/notes/{}", note.id))
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("note.entity.title", "Restricted target")
        .missing("note.entity.slug");

    app.get("/notes/create")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .missing("entities.0");
    app.get("/notes/create")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entities.0.id", book.id.to_string());

    app.post("/notes")
        .acting_as(&researcher)
        .form([
            ("content", "Blocked note"),
            ("entity_type", "book"),
            ("entity_id", book.id.to_string().as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["entity_id"]);
    assert!(Note::first_where(Note::content.eq("Blocked note")).await?.is_none());

    Ok(())
}
