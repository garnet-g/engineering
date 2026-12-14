"use client";

import { useEffect, useId, useRef, useState } from "react";
import { INPUT, LABEL } from "@/components/forms/Help";
import { Icon } from "@/components/ui/Icon";
import { acceptFor, checkUpload, typesText, UPLOAD_TYPES, type SignedUpload, type UploadKind } from "@/contracts/uploads";
import { cx } from "@/lib/cx";
import { fetchJson, FetchJsonError } from "@/lib/fetch-json";
import { safeNext } from "@/lib/auth/safe-next";

/** Fired (bubbling) on the field when an upload finishes, so a form can save itself. */
export const UPLOAD_DONE_EVENT = "ec-upload-done";
/** Set on the form while any upload in it is running; submits are refused meanwhile. */
const BUSY_ATTR = "data-uploading";

type Props = {
  kind: UploadKind;
  /** Name of the hidden input that carries the upload key into the form. */
  name: string;
  label: string;
  /** Defaults to the kind's types (acceptFor). */
  accept?: string;
  hint?: string;
  /** A file already chosen (from the profile), shown until replaced or removed. */
  defaultFile?: { key: string; name: string } | null;
  /** A server error for this field (e.g. "Upload this certificate again."). */
  error?: string;
};

type State =
  | { at: "idle" }
  | { at: "uploading"; name: string; percent: number }
  | { at: "done"; key: string; name: string }
  | { at: "error"; message: string };

const SERVER_TROUBLE = "The upload did not finish. Check your connection and try again.";
/** Progress is announced to screen readers in steps of this many percent, not on every event. */
const ANNOUNCE_STEP = 25;

/** The type browsers leave blank for some files, from the extension (the server checks the bytes anyway). */
function contentTypeOf(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return Object.values(UPLOAD_TYPES).find((t) => t.extensions.includes(ext))?.mime ?? "";
}

function csrfToken(): string {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? "";
}

function errorText(body: unknown): string | null {
  const e = body && typeof body === "object" ? (body as { error?: unknown }).error : null;
  return typeof e === "string" ? e : null;
}

/** PUT the file with progress. Resolves on 2xx; rejects with a message to show. */
function put(signed: SignedUpload, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signed.url);
    for (const [k, v] of Object.entries(signed.fields)) xhr.setRequestHeader(k, v);
    if (new URL(signed.url, window.location.href).origin === window.location.origin) xhr.setRequestHeader("x-csrf-token", csrfToken());
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      if (xhr.status === 401) {
        const login = body && typeof body === "object" ? (body as { login?: unknown }).login : undefined;
        window.location.assign(safeNext(login, "/login"));
      }
      reject(new Error(errorText(body) ?? SERVER_TROUBLE));
    };
    xhr.onerror = () => reject(new Error(SERVER_TROUBLE));
    xhr.send(file);
  });
}

/**
 * File upload (base spec 5.5): checks type and size here, asks /api/uploads/sign for a key, PUTs
 * the file with a progress bar, then writes the key into a hidden input named `name`. While it runs,
 * the form's submit buttons are disabled and submitting is refused. Errors show inline (role="alert").
 *
 * Accessibility: the file input is never disabled while uploading, so focus stays on it (it is
 * marked aria-disabled and ignores clicks and new files until the upload ends). A polite live region,
 * empty when the page loads, announces the start, progress in 25% steps and "Upload complete".
 */
export function UploadField({ kind, name, label, accept, hint, defaultFile = null, error }: Props) {
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>(defaultFile ? { at: "done", ...defaultFile } : { at: "idle" });
  // A server error describes the file the page was rendered with; a new choice replaces it.
  const [touched, setTouched] = useState(false);
  const uploading = state.at === "uploading";
  // Read synchronously by the input's handlers (state updates are not visible to them yet).
  const busy = useRef(false);
  const [said, setSaid] = useState("");

  // Lock the form while uploading: disable its submit buttons and refuse submits (Enter in a field).
  useEffect(() => {
    const form = wrap.current?.closest("form");
    if (!form || !uploading) return;
    const buttons = [...form.querySelectorAll<HTMLButtonElement>('button[type="submit"], button:not([type])')].filter((b) => !b.disabled);
    // Capture on the form runs before React's root listener: stopping here keeps the action from running.
    const block = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    form.setAttribute(BUSY_ATTR, "true");
    form.addEventListener("submit", block, true);
    for (const b of buttons) b.disabled = true;
    return () => {
      form.removeEventListener("submit", block, true);
      for (const b of buttons) b.disabled = false;
      if (!form.querySelector('[data-upload-state="uploading"]')) form.removeAttribute(BUSY_ATTR);
    };
  }, [uploading]);

  // Tell the form once the new state is committed (and the upload lock is gone), not before.
  const announce = useRef<string | null>(null);
  useEffect(() => {
    if (announce.current === null) return;
    const key = announce.current;
    announce.current = null;
    wrap.current?.dispatchEvent(new CustomEvent(UPLOAD_DONE_EVENT, { bubbles: true, detail: { name, key } }));
  }, [state, name]);

  async function choose(file: File | undefined) {
    if (!file || busy.current) return;
    setTouched(true);
    const req = { kind, filename: file.name, size: file.size, contentType: contentTypeOf(file) };
    const checked = checkUpload(req);
    if ("error" in checked) {
      setState({ at: "error", message: checked.error });
      return;
    }
    busy.current = true;
    setState({ at: "uploading", name: file.name, percent: 0 });
    setSaid(`Uploading ${file.name}`);
    let step = 0;
    const progress = (percent: number) => {
      setState({ at: "uploading", name: file.name, percent });
      const reached = Math.floor(percent / ANNOUNCE_STEP) * ANNOUNCE_STEP;
      if (reached > step) {
        step = reached;
        setSaid(`Uploading ${file.name}: ${reached}%`);
      }
    };
    try {
      const signed = await fetchJson<SignedUpload>("/api/uploads/sign", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrfToken() },
        body: JSON.stringify(req),
      });
      await put(signed, file, progress);
      announce.current = signed.key;
      setState({ at: "done", key: signed.key, name: file.name });
      setSaid(`Upload complete: ${file.name}`);
    } catch (e) {
      const message = e instanceof FetchJsonError ? (errorText(e.body) ?? SERVER_TROUBLE) : e instanceof Error ? e.message : SERVER_TROUBLE;
      setState({ at: "error", message });
      // The error itself is announced (role="alert"); clear the progress message.
      setSaid("");
    } finally {
      busy.current = false;
      if (input.current) input.current.value = "";
    }
  }

  function remove() {
    setTouched(true);
    announce.current = "";
    setState({ at: "idle" });
  }

  const shownError = state.at === "error" ? state.message : touched ? undefined : error;
  const hintText = hint ?? `${typesText(kind)}, up to 10 MB.`;
  const describe = [`${id}-hint`, shownError && `${id}-error`].filter(Boolean).join(" ");

  return (
    <div ref={wrap} data-upload-state={state.at}>
      <input type="hidden" name={name} value={state.at === "done" ? state.key : ""} />
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {state.at === "done" && (
        <div className="mb-2 flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-btn border border-line bg-sand px-3.5 py-2">
          <Icon name="file" className="text-teal" />
          <span className="min-w-0 flex-1 break-words text-[15px] font-semibold">{state.name}</span>
          <button
            type="button"
            onClick={remove}
            aria-label={`Remove ${state.name}`}
            className="inline-flex min-h-11 items-center rounded-btn px-2 text-sm font-semibold underline underline-offset-2"
          >
            Remove
          </button>
        </div>
      )}
      <input
        ref={input}
        id={id}
        type="file"
        accept={accept ?? acceptFor(kind)}
        aria-disabled={uploading || undefined}
        aria-describedby={describe}
        aria-invalid={shownError ? true : undefined}
        onClick={(e) => {
          // Keeps focus here but opens no file picker while an upload runs.
          if (busy.current) e.preventDefault();
        }}
        onChange={(e) => void choose(e.currentTarget.files?.[0])}
        className={cx(
          INPUT,
          "cursor-pointer py-2 aria-disabled:cursor-progress aria-disabled:opacity-60 file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-btn file:border-0 file:bg-sand file:px-3 file:font-semibold file:text-ink",
        )}
      />
      <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-muted">
        {state.at === "done" ? `Choose another file to replace it. ${hintText}` : hintText}
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
      {uploading && (
        <div className="mt-2">
          <progress max={100} value={state.percent} aria-label={`Uploading ${state.name}`} className="h-2 w-full overflow-hidden rounded-full accent-teal" />
          <p className="mt-1 text-[13px] text-muted">
            Uploading {state.name}: {state.percent}%
          </p>
        </div>
      )}
      {shownError && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium text-danger">
          <Icon name="alert" className="mt-px !h-4 !w-4" />
          <span>{shownError}</span>
        </p>
      )}
    </div>
  );
}
