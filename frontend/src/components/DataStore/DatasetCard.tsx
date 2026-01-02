import { IconCheck, IconDownload, IconEye, IconLoader2, IconPlayerPlay, IconTrash } from "@tabler/icons-react";
import { Card } from "../shared/Card";
import type { DatasetMeta } from "../../types";
import { formatBytes, formatDate } from "../../lib/utils";
import { cn } from "../../lib/utils";

type Props = {
  dataset: DatasetMeta;
  isSelected?: boolean;
  isLoading?: boolean;
  onPreview: (dataset: DatasetMeta) => void;
  onLoad: (dataset: DatasetMeta) => void;
  onDelete: (dataset: DatasetMeta) => void;
  downloadUrl: string;
};

export const DatasetCard = ({
  dataset,
  isSelected,
  isLoading,
  onPreview,
  onLoad,
  onDelete,
  downloadUrl,
}: Props) => {
  return (
    <Card
      className={cn(
        "p-4 h-full flex flex-col justify-between transition-all duration-200",
        isSelected && "ring-2 ring-emerald-500/60 bg-emerald-500/5",
        isLoading && "ring-2 ring-blue-500/40 bg-blue-500/5"
      )}
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              {isLoading ? (
                <span className="flex items-center justify-center w-5 h-5 rounded-full bg-blue-500 text-white">
                  <IconLoader2 className="w-3 h-3 animate-spin" />
                </span>
              ) : isSelected ? (
                <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500 text-white">
                  <IconCheck className="w-3 h-3" />
                </span>
              ) : null}
              <h3 className="text-base font-semibold text-white truncate">{dataset.name}</h3>
            </div>
          </div>
        </div>

        {dataset.description?.trim() && (
          <p className="text-sm text-slate-400 line-clamp-2">{dataset.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>{formatBytes(dataset.sizeBytes)}</span>
          <span className="text-slate-600">·</span>
          <span>{formatDate(dataset.createdAt)}</span>
          {dataset.rowCount !== undefined && dataset.columnCount !== undefined && (
            <>
              <span className="text-slate-600">·</span>
              <span>
                {dataset.rowCount.toLocaleString()} rows × {dataset.columnCount} cols
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex gap-1.5 mt-4">
        <button
          onClick={() => onLoad(dataset)}
          disabled={isLoading}
          className={cn(
            "flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all",
            isLoading
              ? "bg-blue-500/20 text-blue-400 cursor-wait"
              : isSelected
              ? "bg-emerald-500/20 text-emerald-400 cursor-default"
              : "bg-white/5 text-slate-200 hover:bg-white/10"
          )}
        >
          {isLoading ? (
            <>
              <IconLoader2 className="w-4 h-4 animate-spin" />
              Loading...
            </>
          ) : isSelected ? (
            <>
              <IconCheck className="w-4 h-4" />
              Loaded
            </>
          ) : (
            <>
              <IconPlayerPlay className="w-4 h-4" />
              Load
            </>
          )}
        </button>
        <button
          onClick={() => onPreview(dataset)}
          disabled={isLoading}
          className="flex items-center justify-center w-10 h-10 rounded-lg bg-white/5 text-slate-300 hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="Preview"
        >
          <IconEye className="w-4 h-4" />
        </button>
        <a
          href={downloadUrl}
          download
          className={cn(
            "flex items-center justify-center w-10 h-10 rounded-lg bg-white/5 text-slate-300 hover:bg-white/10 transition-colors",
            isLoading && "pointer-events-none opacity-50"
          )}
          title="Download"
        >
          <IconDownload className="w-4 h-4" />
        </a>
        <button
          onClick={() => onDelete(dataset)}
          disabled={isLoading}
          className="flex items-center justify-center w-10 h-10 rounded-lg bg-white/5 text-red-400/70 hover:bg-red-500/10 hover:text-red-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="Delete"
        >
          <IconTrash className="w-4 h-4" />
        </button>
      </div>
    </Card>
  );
};
