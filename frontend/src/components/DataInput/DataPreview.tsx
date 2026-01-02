type Props = {
  content: string;
};

export const DataPreview = ({ content }: Props) => {
  if (!content) {
    return <p className="text-slate-500 text-sm">No dataset loaded yet.</p>;
  }
  const lines = content.split("\n").slice(0, 8);
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-slate-100">
      {lines.map((line, idx) => (
        <pre key={idx} className="whitespace-pre-wrap">
          {line}
        </pre>
      ))}
      {content.split("\n").length > lines.length && <p className="text-slate-500 mt-2">...truncated</p>}
    </div>
  );
};


