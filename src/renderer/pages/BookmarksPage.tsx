import React, { useState } from 'react';
import type { BookmarkFolder, BookmarkItem } from '@shared/types';

export const BookmarksPage: React.FC<{
  bookmarks: BookmarkItem[];
  folders: BookmarkFolder[];
  onNavigate: (url: string) => void;
}> = ({ bookmarks, folders, onNavigate }) => {
  const [search, setSearch] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<number | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [editing, setEditing] = useState<BookmarkItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [dragId, setDragId] = useState<number | null>(null);

  const filtered = bookmarks.filter((bm) => {
    const matchesFolder = selectedFolder === null || bm.folderId === selectedFolder;
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || bm.title.toLowerCase().includes(q) || bm.url.toLowerCase().includes(q);
    return matchesFolder && matchesSearch;
  });

  return (
    <div style={{ maxWidth: 920, margin: '28px auto', padding: '0 24px 48px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Bookmarks</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn-secondary"
            onClick={async () => {
              const res = await window.masoomAPI.importBookmarksHtml();
              if (res) setStatusMsg(`Imported ${res.importedCount} bookmark(s).`);
            }}
          >
            Import HTML
          </button>
          <button
            className="btn-secondary"
            onClick={async () => {
              const file = await window.masoomAPI.exportBookmarksHtml();
              if (file) setStatusMsg(`Exported to ${file}`);
            }}
          >
            Export HTML
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="card" style={{ marginBottom: 12, padding: '10px 14px' }}>
          {statusMsg}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search bookmarks..."
          style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)' }}
        />
        <input
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          placeholder="New folder name..."
          style={{ width: 200, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)' }}
        />
        <button
          className="btn-primary"
          onClick={() => {
            if (!newFolderName.trim()) return;
            void window.masoomAPI.addBookmarkFolder(newFolderName.trim(), selectedFolder);
            setNewFolderName('');
          }}
        >
          + Folder
        </button>
      </div>

      <div style={{ display: 'flex', gap: 18 }}>
        <aside style={{ width: 210, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button
            className={selectedFolder === null ? 'btn-primary' : 'btn-secondary'}
            style={{ textAlign: 'left' }}
            onClick={() => setSelectedFolder(null)}
          >
            All Bookmarks ({bookmarks.length})
          </button>
          {folders.map((f) => (
            <div key={f.id} style={{ display: 'flex', gap: 4 }}>
              <button
                className={selectedFolder === f.id ? 'btn-primary' : 'btn-secondary'}
                style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                onClick={() => setSelectedFolder(f.id)}
              >
                {f.parentId ? '↳ ' : ''}{f.name}
              </button>
              <button
                className="btn-danger"
                title="Delete folder"
                onClick={() => {
                  if (selectedFolder === f.id) setSelectedFolder(null);
                  void window.masoomAPI.deleteBookmarkFolder(f.id);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </aside>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {editing && (
            <div className="card" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                style={{ flex: 1, padding: 7, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)' }}
              />
              <input
                value={editUrl}
                onChange={(e) => setEditUrl(e.target.value)}
                style={{ flex: 1, padding: 7, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)' }}
              />
              <button
                className="btn-primary"
                onClick={() => {
                  void window.masoomAPI.updateBookmark({
                    id: editing.id,
                    title: editTitle,
                    url: editUrl,
                    folderId: editing.folderId
                  });
                  setEditing(null);
                }}
              >
                Save
              </button>
              <button className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="muted">No bookmarks found.</div>
          ) : (
            filtered.map((bm, idx) => (
              <div
                key={bm.id}
                draggable
                onDragStart={() => setDragId(bm.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragId !== null && dragId !== bm.id) {
                    void window.masoomAPI.reorderBookmark(dragId, idx);
                  }
                  setDragId(null);
                }}
                className="card"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
              >
                <div style={{ overflow: 'hidden', cursor: 'pointer', flex: 1 }} onClick={() => onNavigate(bm.url)}>
                  <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {bm.title}
                  </div>
                  <div className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {bm.url}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      setEditing(bm);
                      setEditTitle(bm.title);
                      setEditUrl(bm.url);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="btn-danger"
                    onClick={() => void window.masoomAPI.removeBookmark(bm.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
