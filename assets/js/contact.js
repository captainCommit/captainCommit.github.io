// Contact form.
//
// Set CONTACT_ENDPOINT to the Google Apps Script web app URL from /gas/Code.gs
// (or any URL that accepts a JSON POST of { t, name, email, subject, message }
// and answers { ok: true }). While it is empty, submitting opens the visitor's
// mail client instead.
var CONTACT_ENDPOINT = "https://script.google.com/macros/s/AKfycbxNuD9w-t3kSFzW9Wq40HRoM7_rvnPlQ3endW52OP7CDFkgheGkGXhpH69F1WqtszEZ/exec";
var CONTACT_EMAIL = "suparno.karmakar.1729@gmail.com";

(function () {
  var form = document.getElementById("contact-form");
  if (!form) return;

  var statusEl = document.getElementById("form-status");
  var button = document.getElementById("submit-btn");
  var buttonLabel = button.querySelector("span");
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function setStatus(kind, text) {
    statusEl.className = "form-status show " + kind;
    statusEl.textContent = text;
  }

  function validate() {
    var ok = true;
    var checks = {
      name: function (v) { return v.length > 0; },
      email: function (v) { return EMAIL_RE.test(v); },
      message: function (v) { return v.length >= 10; }
    };
    Object.keys(checks).forEach(function (id) {
      var input = form.elements[id];
      var valid = checks[id](input.value.trim());
      input.closest(".field").classList.toggle("invalid", !valid);
      input.setAttribute("aria-invalid", String(!valid));
      if (!valid && ok) { input.focus(); ok = false; }
    });
    return ok;
  }

  form.addEventListener("input", function (e) {
    var field = e.target.closest(".field.invalid");
    if (field) field.classList.remove("invalid");
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    statusEl.className = "form-status";
    if (form.elements.website.value) return; // bot filled the honeypot
    if (!validate()) return;

    var data = {
      name: form.elements.name.value.trim(),
      email: form.elements.email.value.trim(),
      subject: form.elements.subject.value.trim() || "Hello from your website",
      message: form.elements.message.value.trim()
    };

    if (!CONTACT_ENDPOINT) {
      var body = data.message + "\n\n— " + data.name + " (" + data.email + ")";
      window.location.href = "mailto:" + CONTACT_EMAIL +
        "?subject=" + encodeURIComponent(data.subject) +
        "&body=" + encodeURIComponent(body);
      setStatus("ok", "Your email app should open with the message filled in. If it doesn't, email me directly at " + CONTACT_EMAIL + ".");
      return;
    }

    button.disabled = true;
    buttonLabel.textContent = "Sending…";

    data.t = "contact";
    data.website = form.elements.website.value;

    fetch(CONTACT_ENDPOINT, {
      method: "POST",
      // text/plain keeps this a "simple" request, so there's no CORS preflight
      // (Apps Script web apps can't answer one).
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(data)
    })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (reply) {
        if (!reply || reply.ok !== true) throw new Error((reply && reply.error) || "rejected");
        form.reset();
        setStatus("ok", "Thanks, " + data.name + "! Your message is on its way. I'll get back to you soon.");
      })
      .catch(function () {
        setStatus("bad", "Something went wrong sending that. Please try again, or email me at " + CONTACT_EMAIL + ".");
      })
      .finally(function () {
        button.disabled = false;
        buttonLabel.textContent = "Send message";
      });
  });
})();
