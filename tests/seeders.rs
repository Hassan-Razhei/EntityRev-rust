use app::actions::system::commands::SystemCommand;
use app::models::{
    Activity, Book, Category, Comment, ContentNode, Deletion, Language, Note, Series, Tag, Topic, User, UserRole,
};
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_db_seed_command_populates_the_archive_once(_app: Application) -> laravel::Result<()> {
    let output = SystemCommand::DbSeed.run().await?;
    assert_eq!(output.command, "db:seed");
    assert_eq!(output.output, "تم بذر قاعدة البيانات بنجاح.");

    let first = counts().await?;
    assert_eq!(first.users, 14);
    assert_eq!(first.languages, 15);
    assert_eq!(first.categories, 12);
    assert_eq!(first.topics, 11);
    assert_eq!(first.tags, 15);
    assert_eq!(first.series, 4);
    assert_eq!(first.books, 8);
    assert_eq!(first.content_nodes, 13);
    assert_eq!(first.comments, 5);
    assert_eq!(first.notes, 5);
    assert_eq!(first.activities, 6);
    assert_eq!(first.deletions, 2);

    let admin = User::query()
        .filter(User::email.eq("admin@admin.com"))
        .first_or_fail()
        .await?;
    assert_eq!(admin.role, UserRole::SuperAdmin);

    SystemCommand::DbSeed.run().await?;
    assert_eq!(counts().await?, first);

    Ok(())
}

#[derive(Debug, PartialEq, Eq)]
struct Counts {
    users: u64,
    languages: u64,
    categories: u64,
    topics: u64,
    tags: u64,
    series: u64,
    books: u64,
    content_nodes: u64,
    comments: u64,
    notes: u64,
    activities: u64,
    deletions: u64,
}

async fn counts() -> laravel::Result<Counts> {
    Ok(Counts {
        users: User::query().count().await?,
        languages: Language::query().count().await?,
        categories: Category::query().count().await?,
        topics: Topic::query().count().await?,
        tags: Tag::query().count().await?,
        series: Series::query().count().await?,
        books: Book::query().count().await?,
        content_nodes: ContentNode::query().count().await?,
        comments: Comment::query().count().await?,
        notes: Note::query().count().await?,
        activities: Activity::query().count().await?,
        deletions: Deletion::query().count().await?,
    })
}
