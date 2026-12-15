use laravel::model::{MorphKey, join_row, morph};

use crate::models::{Audio, Book, Manuscript, Video};

/// The entity types the `authorables` join table can point at.
#[morph]
pub enum AuthorableEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

#[join_row(table = "authorables")]
pub struct Authorable {
    pub authorable: MorphKey<AuthorableEntity>,
}

/// The entity types the `categorizables` join table can point at.
#[morph]
pub enum CategorizableEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

#[join_row(table = "categorizables")]
pub struct Categorizable {
    pub entity: MorphKey<CategorizableEntity>,
}
