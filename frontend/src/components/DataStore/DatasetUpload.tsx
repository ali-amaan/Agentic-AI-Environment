import { useCallback, useRef, useState } from "react";
import { IconUpload, IconX, IconFile, IconLoader2 } from "@tabler/icons-react";
import { Card } from "../shared/Card";

type Props = {
  onUpload: (file: File, info: { name?: string; description?: string }) => Promise<void>;
};

const ACCEPTED_TYPES = [
  "text/csv",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/json",
  ".csv",
  ".json",
  ".xlsx",
  ".xls",
  "text/plain",
];

export const DatasetUpload = ({ onUpload }: Props) => {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const f = files[0];
      setFile(f);
      if (!name) setName(f.name.replace(/\.[^/.]+$/, ""));
      setError(null);
    },
    [name]
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleUpload = async () => {
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      await onUpload(file, { name: name.trim() || undefined, description: description.trim() || undefined });
      setFile(null);
      setName("");
      setDescription("");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Upload failed. Please try again.";
      setError(message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="p-5">
      <div className="grid md:grid-cols-2 gap-5">
        {/* Drop Zone */}
        <div
          className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer ${
            dragActive
              ? "border-blue-400 bg-blue-500/10"
              : file
              ? "border-emerald-500/30 bg-emerald-500/5"
              : "border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]"
          }`}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragActive(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragActive(false);
          }}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          {file ? (
            <div className="space-y-2">
              <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-500/20 flex items-center justify-center">
                <IconFile className="w-6 h-6 text-emerald-400" />
              </div>
              <p className="text-white font-medium">{file.name}</p>
              <p className="text-xs text-slate-400">{(file.size / 1024).toFixed(1)} KB</p>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setFile(null);
                  setName("");
                }}
                className="text-xs text-slate-400 hover:text-white transition-colors"
              >
                Remove
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="w-12 h-12 mx-auto rounded-xl bg-white/5 flex items-center justify-center">
                <IconUpload className="w-6 h-6 text-slate-300" />
              </div>
              <div>
                <p className="text-white font-medium">Drop a file or click to browse</p>
                <p className="text-xs text-slate-500 mt-1">CSV, JSON, Excel supported</p>
              </div>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TYPES.join(",")}
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>

        {/* Form Fields */}
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">Name</label>
            <input
              className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-white/20 transition-all"
              placeholder="Dataset name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">
              Description <span className="text-slate-500 font-normal">(optional)</span>
            </label>
            <textarea
              className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-white/20 resize-none transition-all"
              placeholder="What's in this dataset?"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400">
              <IconX className="w-4 h-4" />
              {error}
            </div>
          )}

          <button
            onClick={handleUpload}
            disabled={uploading || !file}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 font-medium text-sm hover:bg-slate-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {uploading ? (
              <>
                <IconLoader2 className="w-4 h-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <IconUpload className="w-4 h-4" />
                Upload Dataset
              </>
            )}
          </button>
        </div>
      </div>
    </Card>
  );
};
