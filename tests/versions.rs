use app::models::{Book, Language, Manuscript, Publisher, Shelf, User, Version};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_version_joins_its_entity_and_publication_records(_app: Application) -> laravel::Result<()> {
    let publisher = Publisher::factory().create().await?;
    let language = Language::factory().create().await?;
    let shelf = Shelf::factory().create().await?;
    let book = Book::factory().create().await?;

    let version = Version::factory()
        .of_book(&book)
        .published_by(&publisher)
        .in_language(&language)
        .stored_on(&shelf)
        .create()
        .await?;

    assert_eq!(publisher.versions().count().await?, 1);
    assert_eq!(language.versions().count().await?, 1);
    assert_eq!(shelf.versions().count().await?, 1);
    assert_eq!(version.publisher_id, Some(publisher.id));
    assert_eq!(version.language_id, Some(language.id));
    assert_eq!(version.shelf_id, Some(shelf.id));

    Ok(())
}

#[laravel::test]
async fn the_manuscript_show_lists_its_editions(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let publisher = Publisher::factory().named("دار الكتب").create().await?;
    let manuscript = Manuscript::factory().create().await?;

    create!(manuscript.versions() {
        title: "الطبعة الأولى",
        publisher: &publisher,
        edition_gregorian_year: 1990,
    })
    .await?;

    app.get(format!("/manuscripts/{}", manuscript.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Show")
        .equals("manuscript.versions.0.title", "الطبعة الأولى")
        .equals("manuscript.versions.0.publisher.name", "دار الكتب")
        .equals("manuscript.versions.0.edition_gregorian_year", 1990);

    Ok(())
}

#[laravel::test]
async fn the_shelf_show_lists_the_versions_stored_on_it(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let shelf = Shelf::factory().create().await?;
    let publisher = Publisher::factory().named("دار الكتب").create().await?;

    Version::factory()
        .titled("نسخة نادرة")
        .stored_on(&shelf)
        .published_by(&publisher)
        .create()
        .await?;

    app.get(format!("/shelves/{}", shelf.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Shelves/Show")
        .equals("shelf.versions.0.title", "نسخة نادرة")
        .equals("shelf.versions.0.publisher.name", "دار الكتب");

    Ok(())
}
