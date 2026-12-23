import { useRef, useEffect, useState } from "react";
import { Send, Square, Paperclip, X, FileText, Image as ImageIcon } from "lucide-react";
import toast from "react-hot-toast";

const MAX_CHARS = 4000;
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024; // ~8MB, matches backend limit
const ACCEPTED_TYPES = "image/png,image/jpeg,image/webp,image/gif,application/pdf";

export default function ChatInput({
  value,
  onChange,
  onSend,
  onGenerateImage,
  isGenerating,
  onStop,
}) {
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null); // { file, previewUrl } | null
  const [imageMode, setImageMode] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  // Clean up the object URL when the file changes or the component unmounts.
  useEffect(() => {
    return () => {
      if (file?.previewUrl) URL.revokeObjectURL(file.previewUrl);
    };
  }, [file]);

  const handleFilePicked = (e) => {
    const picked = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again later
    if (!picked) return;

    if (picked.size > MAX_ATTACHMENT_BYTES) {
      toast.error("File is too large (max 8MB).");
      return;
    }

    const isImage = picked.type.startsWith("image/");
    const isPdf = picked.type === "application/pdf";
    if (!isImage && !isPdf) {
      toast.error("Only images or PDF files are supported.");
      return;
    }

    setFile({
      file: picked,
      previewUrl: isImage ? URL.createObjectURL(picked) : null,
      isPdf,
    });
  };

  const removeFile = () => {
    if (file?.previewUrl) URL.revokeObjectURL(file.previewUrl);
    setFile(null);
  };

  const handleSend = () => {
    const trimmed = value.trim();
    if (isGenerating) return;

    if (imageMode) {
      if (!trimmed) {
        toast.error("Describe the image you want first.");
        return;
      }
      onGenerateImage(trimmed);
      setImageMode(false);
      return;
    }

    if (!trimmed && !file) return;
    onSend(trimmed, file?.file || null);
    removeFile();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const toggleImageMode = () => {
    if (!imageMode) removeFile(); // can't combine attach + generate
    setImageMode((v) => !v);
  };

  return (
    <div className="border-t border-surface-border bg-surface px-4 lg:px-0 py-4">
      <div className="max-w-3xl mx-auto">
        {imageMode && (
          <div className="mb-2 flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3 py-1.5 w-fit text-xs text-accent">
            <ImageIcon size={13} />
            Describing an image to generate
            <button
              onClick={() => setImageMode(false)}
              className="ml-1 hover:opacity-70"
              aria-label="Cancel image generation"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {file && !imageMode && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-surface-border bg-surface-panel px-3 py-2 w-fit max-w-full">
            {file.previewUrl ? (
              <img
                src={file.previewUrl}
                alt="Attachment preview"
                className="h-10 w-10 rounded-lg object-cover shrink-0"
              />
            ) : (
              <div className="h-10 w-10 rounded-lg bg-surface-raised flex items-center justify-center shrink-0">
                <FileText size={18} className="text-ink-muted" />
              </div>
            )}
            <span className="text-xs text-ink-muted truncate max-w-[160px]">
              {file.file.name}
            </span>
            <button
              onClick={removeFile}
              className="p-1 rounded text-ink-faint hover:text-red-400 hover:bg-surface-border shrink-0"
              aria-label="Remove attachment"
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div className="relative rounded-2xl border border-surface-border bg-surface-panel focus-within:border-accent/60 transition-colors shadow-soft">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value.slice(0, MAX_CHARS))}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder={
              imageMode
                ? "Describe the image you want Nova to create…"
                : "Message Nova… (Shift + Enter for a new line)"
            }
            className="w-full resize-none bg-transparent px-4 pt-3.5 pb-9 text-sm text-ink placeholder:text-ink-faint outline-none max-h-[200px]"
          />

          <div className="absolute left-2 bottom-2 flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_TYPES}
              onChange={handleFilePicked}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isGenerating || imageMode}
              className="p-1.5 rounded-lg text-ink-faint hover:text-ink hover:bg-surface-raised transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Attach an image or PDF"
              title="Attach an image or PDF"
            >
              <Paperclip size={16} />
            </button>
            <button
              onClick={toggleImageMode}
              disabled={isGenerating}
              className={`p-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                imageMode
                  ? "text-accent bg-accent-soft"
                  : "text-ink-faint hover:text-ink hover:bg-surface-raised"
              }`}
              aria-label="Generate an image"
              title="Generate an image"
            >
              <ImageIcon size={16} />
            </button>
            <span className="text-[11px] text-ink-faint">
              {value.length}/{MAX_CHARS}
            </span>
          </div>

          <div className="absolute right-2.5 bottom-2.5">
            {isGenerating ? (
              <button
                onClick={onStop}
                className="flex items-center gap-1.5 rounded-lg bg-surface-raised border border-surface-border px-3 py-1.5 text-xs font-medium text-ink hover:border-red-400/50 hover:text-red-400 transition-colors"
              >
                <Square size={12} className="fill-current" />
                Stop
              </button>
            ) : (
              <button
                onClick={handleSend}
                disabled={!value.trim() && !file}
                className="flex items-center justify-center h-8 w-8 rounded-lg bg-accent text-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-accent-hover transition-colors"
                aria-label="Send message"
              >
                <Send size={15} />
              </button>
            )}
          </div>
        </div>
        <p className="text-center text-[11px] text-ink-faint mt-2">
          Nova can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}
