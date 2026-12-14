import { describe, expect, it } from "vitest";
import { acceptFor, checkUpload, displayName, isUploadKey, KIND_TYPES, MAX_DISPLAY_NAME, MAX_UPLOAD_BYTES, typesText, UPLOAD_KINDS, UPLOAD_TYPES } from "./uploads";

describe("upload allowlist", () => {
  it("only pdf, png, jpeg and webp exist, for every kind", () => {
    expect(Object.keys(UPLOAD_TYPES).sort()).toEqual(["jpeg", "pdf", "png", "webp"]);
    for (const k of UPLOAD_KINDS) for (const t of KIND_TYPES[k]) expect(UPLOAD_TYPES).toHaveProperty(t);
    expect(acceptFor("certificate")).not.toMatch(/svg|html/);
  });

  it("accepts matching extension and type, any case", () => {
    expect(checkUpload({ kind: "cv", filename: "CV.PDF", size: 10, contentType: "application/pdf" })).toEqual({ type: "pdf" });
    expect(checkUpload({ kind: "certificate", filename: "a.jpeg", size: 10, contentType: "image/jpeg" })).toEqual({ type: "jpeg" });
    expect(checkUpload({ kind: "avatar", filename: "me.webp", size: MAX_UPLOAD_BYTES, contentType: "image/webp" })).toEqual({ type: "webp" });
  });

  it.each([
    [{ kind: "cv", filename: "cv.pdf.exe", size: 10, contentType: "application/pdf" }],
    [{ kind: "cv", filename: "cv", size: 10, contentType: "application/pdf" }],
    [{ kind: "certificate", filename: "x.svg", size: 10, contentType: "image/svg+xml" }],
    [{ kind: "certificate", filename: "x.png", size: 10, contentType: "image/svg+xml" }],
    [{ kind: "certificate", filename: "x.html", size: 10, contentType: "text/html" }],
    [{ kind: "logo", filename: "x.pdf", size: 10, contentType: "application/pdf" }],
    [{ kind: "cv", filename: "x.pdf", size: MAX_UPLOAD_BYTES + 1, contentType: "application/pdf" }],
    [{ kind: "cv", filename: "x.pdf", size: -1, contentType: "application/pdf" }],
    [{ kind: "cv", filename: "x.pdf", size: "10", contentType: "application/pdf" }],
    [{ kind: "nope", filename: "x.pdf", size: 10, contentType: "application/pdf" }],
    [{ kind: "cv", filename: 42, size: 10, contentType: "application/pdf" }],
  ])("refuses %o", (req) => {
    expect(checkUpload(req)).toHaveProperty("error");
  });

  it("names the types in plain words", () => {
    expect(typesText("cv")).toBe("PDF");
    expect(typesText("certificate")).toBe("PDF, PNG, JPG or WebP");
  });
});

describe("displayName", () => {
  it("drops folders, control characters and quotes, and keeps the extension when shortening", () => {
    expect(displayName("C:\\Users\\me\\My CV.pdf")).toBe("My CV.pdf");
    expect(displayName("../../etc/passwd")).toBe("passwd");
    expect(displayName('a"b\r\nc<script>.pdf')).toBe("abcscript.pdf");
    const long = displayName(`${"x".repeat(300)}.pdf`);
    expect(long).toHaveLength(MAX_DISPLAY_NAME);
    expect(long.endsWith(".pdf")).toBe(true);
    expect(displayName("")).toBe("file");
    expect(displayName(".pdf")).toBe("file.pdf");
  });
});

it("upload keys are opaque", () => {
  expect(isUploadKey(`up_${"A".repeat(32)}`)).toBe(true);
  for (const k of ["", "up_short", `up_${"a".repeat(31)}/`, "../up_x", `up_${"a".repeat(33)}`]) expect(isUploadKey(k)).toBe(false);
});
