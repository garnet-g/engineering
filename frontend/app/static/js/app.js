/* Engineers Co: small site-wide behaviour. No dependencies beyond vendored htmx. */
(function () {
  "use strict";

  if (window.htmx) {
    // Validation errors come back as 422 with the re-rendered form: swap them
    // in like a success. Checked before htmx's default rules.
    htmx.config.responseHandling.unshift({ code: "422", swap: true });
  }
  // 401 + HX-Redirect needs no code here: htmx follows HX-Redirect itself.

  // Forms marked data-autosubmit (job filters) submit when a choice changes.
  // Text boxes still wait for Enter or the submit button. Without JS the
  // form's own submit button does the same job.
  document.addEventListener("change", function (event) {
    var field = event.target;
    var form = field && field.form;
    if (!form || !form.hasAttribute("data-autosubmit")) return;
    if (field.type === "search" || field.type === "text") return;
    if (form.requestSubmit) form.requestSubmit();
    else form.submit();
  });

  // After htmx swaps a region marked data-focus-after-swap, move focus to the
  // named element when focus was lost (the clicked link was replaced) so
  // keyboard and screen reader users land on the new results. Focus that is
  // still in a form control (a filter just changed) stays where it is.
  document.addEventListener("htmx:afterSwap", function (event) {
    var target = event.detail && event.detail.target;
    var selector = target && target.getAttribute && target.getAttribute("data-focus-after-swap");
    if (!selector) return;
    var active = document.activeElement;
    if (active && active !== document.body && document.contains(active) && !target.contains(active)) return;
    var next = document.querySelector(selector);
    if (next) next.focus();
  });
})();
