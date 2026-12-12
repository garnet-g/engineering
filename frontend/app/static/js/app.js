/* Engineers Co: small site-wide behaviour. No dependencies beyond vendored htmx. */
(function () {
  "use strict";

  if (window.htmx) {
    // Validation errors come back as 422 with the re-rendered form: swap them
    // in like a success. Checked before htmx's default rules.
    htmx.config.responseHandling.unshift({ code: "422", swap: true });
  }

  // An expired session during an htmx request answers 401 with HX-Redirect
  // pointing at the login page; go there instead of leaving the page stuck.
  document.addEventListener("htmx:responseError", function (event) {
    var xhr = event.detail.xhr;
    if (!xhr || xhr.status !== 401) return;
    var target = xhr.getResponseHeader("HX-Redirect");
    // Only follow same-site paths ("/login?next=..."), never "//host" or schemes.
    if (target && target.charAt(0) === "/" && target.charAt(1) !== "/" && target.charAt(1) !== "\\") {
      window.location = target;
    }
  });
})();
