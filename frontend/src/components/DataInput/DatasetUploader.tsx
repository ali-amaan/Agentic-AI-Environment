import { useState } from "react";
import { Button } from "../shared/Button";

type Props = {
  onContent: (content: string) => Promise<void>;
};

export const DatasetUploader = ({ onContent }: Props) => {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);

  const handleUpload = async () => {
    if (!text.trim()) return;
    setLoading(true);
    await onContent(text.trim());
    setLoading(false);
  };

  const handleFile = async (file: File) => {
    const content = await file.text();
    setText(content);
  };

  return (
    <div className="space-y-3">
      <label className="block">
        <div className="text-sm text-slate-200 mb-1">Paste CSV or text dataset</div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-full min-h-[180px] rounded-xl bg-black/30 border border-white/10 px-4 py-3 text-slate-100"
          placeholder="Paste your dataset here..."
        />
      </label>
      <div className="flex items-center gap-3">
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          onChange={(e) => e.target.files && handleFile(e.target.files[0])}
          className="text-sm text-slate-300"
        />
        <Button onClick={handleUpload} disabled={loading}>
          {loading ? "Uploading..." : "Save Dataset"}
        </Button>
      </div>
    </div>
  );
};


