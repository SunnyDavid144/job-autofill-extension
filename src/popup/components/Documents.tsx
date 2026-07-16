import { useState } from 'react';
import { UserProfile, Document } from '../../types/profile';
import { saveProfile } from '../../storage';

interface DocumentsProps {
  profile: UserProfile;
  onUpdate: () => void;
}

export function Documents({ profile, onUpdate }: DocumentsProps) {
  const [uploading, setUploading] = useState(false);

  const resumes = profile.documents.filter((d) => d.type === 'resume');
  const coverLetters = profile.documents.filter((d) => d.type === 'cover_letter');

  async function handleUpload(type: 'resume' | 'cover_letter') {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,.doc,.docx';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      setUploading(true);
      const reader = new FileReader();
      reader.onload = async () => {
        const newDoc: Document = {
          id: crypto.randomUUID(),
          name: file.name.replace(/\.[^.]+$/, ''),
          type,
          fileName: file.name,
          dataUrl: reader.result as string,
          isDefault: profile.documents.filter((d) => d.type === type).length === 0,
          uploadedAt: Date.now(),
        };

        const updatedDocs = [...profile.documents, newDoc];

        // Also keep legacy fields in sync for backward compat
        const updates: Partial<UserProfile> = { documents: updatedDocs };
        if (type === 'resume' && newDoc.isDefault) {
          updates.resumeFileName = newDoc.fileName;
          updates.resumeDataUrl = newDoc.dataUrl;
        }

        await saveProfile(updates);
        setUploading(false);
        onUpdate();
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  async function setDefault(docId: string, type: 'resume' | 'cover_letter') {
    const updatedDocs = profile.documents.map((d) => ({
      ...d,
      isDefault: d.type === type ? d.id === docId : d.isDefault,
    }));

    const defaultDoc = updatedDocs.find((d) => d.id === docId);
    const updates: Partial<UserProfile> = { documents: updatedDocs };
    if (type === 'resume' && defaultDoc) {
      updates.resumeFileName = defaultDoc.fileName;
      updates.resumeDataUrl = defaultDoc.dataUrl;
    }

    await saveProfile(updates);
    onUpdate();
  }

  async function removeDoc(docId: string) {
    const doc = profile.documents.find((d) => d.id === docId);
    const updatedDocs = profile.documents.filter((d) => d.id !== docId);

    // If removing the default, make the first remaining one default
    if (doc?.isDefault && updatedDocs.length > 0) {
      const sameType = updatedDocs.filter((d) => d.type === doc.type);
      if (sameType.length > 0) sameType[0].isDefault = true;
    }

    const updates: Partial<UserProfile> = { documents: updatedDocs };
    if (doc?.type === 'resume' && doc.isDefault) {
      const newDefault = updatedDocs.find((d) => d.type === 'resume' && d.isDefault);
      updates.resumeFileName = newDefault?.fileName || '';
      updates.resumeDataUrl = newDefault?.dataUrl || '';
    }

    await saveProfile(updates);
    onUpdate();
  }

  async function renameDoc(docId: string, newName: string) {
    const updatedDocs = profile.documents.map((d) =>
      d.id === docId ? { ...d, name: newName } : d
    );
    await saveProfile({ documents: updatedDocs });
    onUpdate();
  }

  return (
    <div className="px-5 py-4 space-y-5">
      {/* Resumes */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-surface-900">Resumes</h3>
          <button
            onClick={() => handleUpload('resume')}
            disabled={uploading}
            className="text-xs font-medium text-brand-600 hover:text-brand-700"
          >
            + Add
          </button>
        </div>

        {resumes.length === 0 ? (
          <EmptyState type="resume" onUpload={() => handleUpload('resume')} />
        ) : (
          <div className="space-y-2">
            {resumes.map((doc) => (
              <DocCard
                key={doc.id}
                doc={doc}
                onSetDefault={() => setDefault(doc.id, 'resume')}
                onRemove={() => removeDoc(doc.id)}
                onRename={(name) => renameDoc(doc.id, name)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Cover Letters */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-surface-900">Cover Letters</h3>
          <button
            onClick={() => handleUpload('cover_letter')}
            disabled={uploading}
            className="text-xs font-medium text-brand-600 hover:text-brand-700"
          >
            + Add
          </button>
        </div>

        {coverLetters.length === 0 ? (
          <EmptyState type="cover letter" onUpload={() => handleUpload('cover_letter')} />
        ) : (
          <div className="space-y-2">
            {coverLetters.map((doc) => (
              <DocCard
                key={doc.id}
                doc={doc}
                onSetDefault={() => setDefault(doc.id, 'cover_letter')}
                onRemove={() => removeDoc(doc.id)}
                onRename={(name) => renameDoc(doc.id, name)}
              />
            ))}
          </div>
        )}
      </section>

      <p className="text-[10px] text-surface-400 text-center pt-2">
        The default document is auto-attached when filling. You can switch before applying.
      </p>
    </div>
  );
}

function DocCard({ doc, onSetDefault, onRemove, onRename }: {
  doc: Document;
  onSetDefault: () => void;
  onRemove: () => void;
  onRename: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(doc.name);

  return (
    <div className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
      doc.isDefault ? 'bg-brand-50 border-brand-200' : 'bg-surface-50 border-surface-100'
    }`}>
      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-white border border-surface-200">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="text-surface-500">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      </div>

      <div className="flex-1 min-w-0">
        {editing ? (
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => { onRename(name); setEditing(false); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { onRename(name); setEditing(false); } }}
            className="text-xs font-medium text-surface-800 bg-white border border-surface-200 rounded px-2 py-1 w-full"
            autoFocus
          />
        ) : (
          <p className="text-xs font-medium text-surface-800 truncate cursor-pointer" onClick={() => setEditing(true)}>
            {doc.name}
          </p>
        )}
        <p className="text-[10px] text-surface-400 truncate">{doc.fileName}</p>
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        {!doc.isDefault && (
          <button
            onClick={onSetDefault}
            className="text-[10px] font-medium text-brand-600 bg-brand-50 px-2 py-1 rounded-md hover:bg-brand-100"
            title="Set as default"
          >
            Default
          </button>
        )}
        {doc.isDefault && (
          <span className="text-[10px] font-medium text-green-700 bg-green-50 px-2 py-1 rounded-md">
            Active
          </span>
        )}
        <button
          onClick={onRemove}
          className="w-6 h-6 flex items-center justify-center rounded text-surface-400 hover:text-red-500 hover:bg-red-50"
          title="Remove"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function EmptyState({ type, onUpload }: { type: string; onUpload: () => void }) {
  return (
    <button
      onClick={onUpload}
      className="w-full p-4 border-2 border-dashed border-surface-200 rounded-xl text-center hover:border-brand-300 transition-colors"
    >
      <p className="text-xs font-medium text-surface-500">No {type}s uploaded</p>
      <p className="text-[10px] text-surface-400 mt-1">Click to upload (PDF, DOC, DOCX)</p>
    </button>
  );
}
