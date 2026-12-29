/** Pure identity keys shared by the native producer and historical readers. */
export const SHINJI_BOOK = 'master.shinji.skill.false-attendant-book';
export const SHINJI_BOOK_ABILITY = 'false-attendant-book.first-empty-seals';
export const shinjiBookDoneKey = (id: string) => id + ':shinji-book-done';
