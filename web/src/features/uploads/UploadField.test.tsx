import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UPLOAD_DONE_EVENT, UploadField } from "./UploadField";

const KEY = `up_${"a".repeat(32)}`;

/** A stand-in XMLHttpRequest whose upload the test drives. */
class FakeXhr {
  static last: FakeXhr | null = null;
  method = "";
  url = "";
  headers: Record<string, string> = {};
  body: unknown = null;
  status = 0;
  responseText = "";
  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(k: string, v: string) {
    this.headers[k.toLowerCase()] = v;
  }
  send(body: unknown) {
    this.body = body;
  }
  progress(loaded: number, total: number) {
    act(() => this.upload.onprogress?.({ lengthComputable: true, loaded, total }));
  }
  finish(status: number, body: unknown = {}) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    act(() => this.onload?.());
  }
}

const fetchMock = vi.fn();
const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());

function setup(props: Partial<Parameters<typeof UploadField>[0]> = {}) {
  render(
    <form onSubmit={onSubmit} aria-label="Profile">
      <UploadField kind="cv" name="cvKey" label="Your CV" {...props} />
      <button type="submit">Save</button>
    </form>,
  );
  return { input: screen.getByLabelText("Your CV") as HTMLInputElement, button: screen.getByRole("button", { name: "Save" }) };
}

const pdf = (name = "cv.pdf", size = 2048, type = "application/pdf") => {
  const f = new File(["%PDF-1.7"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};
const signed = () => new Response(JSON.stringify({ url: `/api/mock-upload/${KEY}`, fields: { "content-type": "application/pdf" }, key: KEY }), { status: 200 });
const hidden = () => document.querySelector<HTMLInputElement>('input[type="hidden"][name="cvKey"]')!;

beforeEach(() => {
  FakeXhr.last = null;
  fetchMock.mockReset();
  onSubmit.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  const meta = document.createElement("meta");
  meta.name = "csrf-token";
  meta.content = "tok123";
  document.head.append(meta);
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.head.querySelector('meta[name="csrf-token"]')?.remove();
});

describe("UploadField", () => {
  it("UploadField disables submit while uploading, shows progress, then writes the key", async () => {
    const { input, button } = setup();
    fetchMock.mockResolvedValueOnce(signed());
    input.focus();
    fireEvent.change(input, { target: { files: [pdf()] } });
    await waitFor(() => expect(FakeXhr.last).not.toBeNull());
    expect(button).toBeDisabled();
    // The file input stays focusable (focus is not dropped to the page) but refuses a new choice.
    expect(input).toBeEnabled();
    expect(input).toHaveAttribute("aria-disabled", "true");
    expect(document.activeElement).toBe(input);
    expect(fireEvent.click(input)).toBe(false);
    expect(input.closest("form")).toHaveAttribute("data-uploading", "true");

    // Sign: same-origin POST with the CSRF token, never the file bytes.
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/uploads/sign");
    expect(new Headers(init.headers).get("x-csrf-token")).toBe("tok123");
    expect(JSON.parse(init.body)).toEqual({ kind: "cv", filename: "cv.pdf", size: 2048, contentType: "application/pdf" });

    // PUT: the signed fields as headers, plus the token (same origin).
    const xhr = FakeXhr.last!;
    expect(xhr.method).toBe("PUT");
    expect(xhr.url).toBe(`/api/mock-upload/${KEY}`);
    expect(xhr.headers).toEqual({ "content-type": "application/pdf", "x-csrf-token": "tok123" });

    // Announcements are throttled to 25% steps; the visible text follows every event.
    expect(screen.getByRole("status")).toHaveTextContent(/^Uploading cv\.pdf$/);
    xhr.progress(300, 2048);
    expect(screen.getByRole("status")).toHaveTextContent(/^Uploading cv\.pdf$/);
    expect(screen.getByText("Uploading cv.pdf: 15%")).toBeInTheDocument();
    xhr.progress(1024, 2048);
    expect(screen.getByRole("status")).toHaveTextContent("Uploading cv.pdf: 50%");
    xhr.progress(1150, 2048);
    expect(screen.getByRole("status")).toHaveTextContent("Uploading cv.pdf: 50%");
    expect(screen.getByText("Uploading cv.pdf: 56%")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Uploading cv.pdf" })).toHaveAttribute("value", "56");
    xhr.progress(1640, 2048);
    expect(screen.getByRole("status")).toHaveTextContent("Uploading cv.pdf: 75%");

    // A file chosen meanwhile (the input is still focusable) is ignored.
    fireEvent.change(input, { target: { files: [pdf("other.pdf")] } });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Submitting meanwhile (Enter in a field) is refused.
    fireEvent.submit(input.closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(hidden().value).toBe("");

    const done = vi.fn();
    input.closest("form")!.addEventListener(UPLOAD_DONE_EVENT, done);
    xhr.finish(200, { key: KEY });
    await waitFor(() => expect(button).toBeEnabled());
    expect(hidden().value).toBe(KEY);
    expect(screen.getByText("cv.pdf")).toBeInTheDocument();
    expect(input.closest("form")).not.toHaveAttribute("data-uploading");
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Upload complete: cv.pdf");
    expect(input).not.toHaveAttribute("aria-disabled");
    expect(document.activeElement).toBe(input);
    fireEvent.submit(input.closest("form")!);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("renders its live region empty on mount, even with a file already chosen", () => {
    setup({ defaultFile: { key: KEY, name: "Old CV.pdf" } });
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
  });

  it("checks type and size before asking the server", async () => {
    const { input, button } = setup();
    fireEvent.change(input, { target: { files: [pdf("setup.exe", 100, "application/x-msdownload")] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a PDF file.");
    fireEvent.change(input, { target: { files: [pdf("big.pdf", 10 * 1024 * 1024 + 1)] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("This file is larger than 10 MB.");
    fireEvent.change(input, { target: { files: [pdf("image.svg", 100, "image/svg+xml")] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a PDF file.");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("shows the server's refusal inline and keeps the form usable", async () => {
    const { input, button } = setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: "This file is larger than 10 MB." }), { status: 422 }));
    fireEvent.change(input, { target: { files: [pdf()] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("This file is larger than 10 MB.");
    expect(button).toBeEnabled();
    expect(hidden().value).toBe("");
  });

  it("an upload error from storage (wrong bytes) is shown, and no key is kept", async () => {
    const { input, button } = setup();
    fetchMock.mockResolvedValueOnce(signed());
    fireEvent.change(input, { target: { files: [pdf()] } });
    await waitFor(() => expect(FakeXhr.last).not.toBeNull());
    FakeXhr.last!.finish(422, { error: "This file is not a real PDF file." });
    expect(await screen.findByRole("alert")).toHaveTextContent("This file is not a real PDF file.");
    expect(button).toBeEnabled();
    expect(hidden().value).toBe("");
  });

  it("a network failure says so", async () => {
    const { input } = setup();
    fetchMock.mockResolvedValueOnce(signed());
    fireEvent.change(input, { target: { files: [pdf()] } });
    await waitFor(() => expect(FakeXhr.last).not.toBeNull());
    act(() => FakeXhr.last!.onerror?.());
    expect(await screen.findByRole("alert")).toHaveTextContent("The upload did not finish.");
  });

  it("shows an existing file and can remove it", async () => {
    setup({ defaultFile: { key: KEY, name: "Old CV.pdf" } });
    expect(hidden().value).toBe(KEY);
    fireEvent.click(screen.getByRole("button", { name: "Remove Old CV.pdf" }));
    expect(hidden().value).toBe("");
    expect(screen.queryByText("Old CV.pdf")).toBeNull();
  });

  it("a server error for the field shows until a new file is chosen", async () => {
    const { input } = setup({ error: "Upload your CV again." });
    expect(screen.getByRole("alert")).toHaveTextContent("Upload your CV again.");
    fetchMock.mockResolvedValueOnce(signed());
    fireEvent.change(input, { target: { files: [pdf()] } });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});
