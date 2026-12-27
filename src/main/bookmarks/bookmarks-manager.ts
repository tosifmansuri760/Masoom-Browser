import type { BookmarkFolder, BookmarkItem } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export class BookmarksManager {
  constructor(private readonly database: MasoomDatabase) {}

  getAll(): { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] } {
    const bookmarks = this.database.db
      .prepare(
        'SELECT id, title, url, folder_id as folderId, position, favicon, created_at as createdAt FROM bookmarks ORDER BY position ASC, created_at DESC'
      )
      .all() as BookmarkItem[];
    const folders = this.database.db
      .prepare(
        'SELECT id, name, parent_id as parentId, position, created_at as createdAt FROM bookmark_folders ORDER BY position ASC, name ASC'
      )
      .all() as BookmarkFolder[];
    return { bookmarks, folders };
  }

  addBookmark(input: {
    title: string;
    url: string;
    folderId?: number | null;
    favicon?: string;
  }): { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] } {
    const url = input.url.trim();
    if (!url || url.startsWith('masoom://')) return this.getAll();
    const maxRow = this.database.db.prepare('SELECT COALESCE(MAX(position), -1) as m FROM bookmarks').get() as {
      m: number;
    };
    this.database.db
      .prepare(
        `INSERT INTO bookmarks (title, url, folder_id, position, favicon, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(url) DO UPDATE SET title = excluded.title, folder_id = excluded.folder_id`
      )
      .run(input.title.trim() || url, url, input.folderId ?? null, maxRow.m + 1, input.favicon || '', Date.now());
    return this.getAll();
  }

  updateBookmark(input: {
    id: number;
    title: string;
    url: string;
    folderId?: number | null;
  }): { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] } {
    this.database.db
      .prepare('UPDATE bookmarks SET title = ?, url = ?, folder_id = ? WHERE id = ?')
      .run(input.title.trim(), input.url.trim(), input.folderId ?? null, input.id);
    return this.getAll();
  }

  reorderBookmark(id: number, newPosition: number): { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] } {
    this.database.db.prepare('UPDATE bookmarks SET position = ? WHERE id = ?').run(newPosition, id);
    return this.getAll();
  }

  removeBookmark(idOrUrl: number | string): { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] } {
    if (typeof idOrUrl === 'number') {
      this.database.db.prepare('DELETE FROM bookmarks WHERE id = ?').run(idOrUrl);
    } else {
      this.database.db.prepare('DELETE FROM bookmarks WHERE url = ?').run(idOrUrl);
    }
    return this.getAll();
  }

  addFolder(name: string, parentId: number | null = null): { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] } {
    const maxRow = this.database.db.prepare('SELECT COALESCE(MAX(position), -1) as m FROM bookmark_folders').get() as {
      m: number;
    };
    this.database.db
      .prepare('INSERT INTO bookmark_folders (name, parent_id, position, created_at) VALUES (?, ?, ?, ?)')
      .run(name.trim(), parentId, maxRow.m + 1, Date.now());
    return this.getAll();
  }

  deleteFolder(id: number): { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] } {
    this.database.db.prepare('DELETE FROM bookmark_folders WHERE id = ?').run(id);
    return this.getAll();
  }

  search(query: string): BookmarkItem[] {
    const q = `%${query.trim()}%`;
    return this.database.db
      .prepare(
        'SELECT id, title, url, folder_id as folderId, position, favicon, created_at as createdAt FROM bookmarks WHERE title LIKE ? OR url LIKE ? ORDER BY position ASC'
      )
      .all(q, q) as BookmarkItem[];
  }

  importNetscapeHtml(html: string): { importedCount: number; data: { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] } } {
    const linkRegex = /<A\s+[^>]*HREF=["']([^"']+)["'][^>]*>([^<]*)<\/A>/gi;
    let importedCount = 0;
    let match: RegExpExecArray | null;
    while ((match = linkRegex.exec(html)) !== null) {
      const url = match[1].trim();
      const title = match[2].trim() || url;
      if (url.startsWith('http://') || url.startsWith('https://')) {
        this.addBookmark({ title, url });
        importedCount += 1;
      }
    }
    return { importedCount, data: this.getAll() };
  }

  exportNetscapeHtml(): string {
    const { bookmarks, folders } = this.getAll();
    const lines = [
      '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
      '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
      '<TITLE>Masoom Bookmarks</TITLE>',
      '<H1>Bookmarks</H1>',
      '<DL><p>'
    ];
    for (const folder of folders.filter((f) => f.parentId === null)) {
      lines.push(`  <DT><H3>${escapeHtml(folder.name)}</H3>`);
      lines.push('  <DL><p>');
      for (const bm of bookmarks.filter((b) => b.folderId === folder.id)) {
        lines.push(`    <DT><A HREF="${escapeHtml(bm.url)}">${escapeHtml(bm.title)}</A>`);
      }
      lines.push('  </DL><p>');
    }
    for (const bm of bookmarks.filter((b) => b.folderId === null)) {
      lines.push(`  <DT><A HREF="${escapeHtml(bm.url)}">${escapeHtml(bm.title)}</A>`);
    }
    lines.push('</DL><p>');
    return lines.join('\n');
  }
}
