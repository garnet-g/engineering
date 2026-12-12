/* Engineers Co: small site-wide behaviour. No dependencies beyond vendored htmx. */
(function () {
  "use strict";

  if (window.htmx) {
    // Validation errors come back as 422 with the re-rendered form: swap them
    // in like a success. Checked before htmx's default rules.
    htmx.config.responseHandling.unshift({ code: "422", swap: true });
  }
  // 401 + HX-Redirect needs no code here: htmx follows HX-Redirect itself.
})();
