'use strict';

/* =========================================================
   Helpers
========================================================= */
function ensureBackdrop() {
  let b = document.getElementById('backdrop');
  if (!b) {
    b = document.createElement('div');
    b.id = 'backdrop';
    b.setAttribute('aria-hidden', 'true');
    b.className =
      'fixed inset-0 bg-black/40 opacity-0 pointer-events-none transition-opacity duration-300 md:hidden';
    document.body.appendChild(b);
  }
  return b;
}

function lockScroll(on) {
  document.documentElement.classList.toggle('overflow-hidden', on);
}

const money = (num) => '$' + Number(num || 0).toFixed(2);

function ready(fn) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fn, { once: true });
  } else {
    fn();
  }
}

/* =========================================================
   API helper (FIXED)
   - ignores window.API_BASE="" (empty string)
   - tries /api first, then root
========================================================= */
const API_BASE = (() => {
  const v = window.API_BASE;
  if (typeof v === 'string' && v.trim() !== '') return v.trim().replace(/\/+$/, '');
  return '/api';
})();

function joinUrl(base, path) {
  const b = (base || '').replace(/\/+$/, '');
  const p = (path || '').replace(/^\/+/, '');
  if (!b) return '/' + p;
  return b + '/' + p;
}

async function apiFetch(path, options) {
  const bases = Array.from(new Set([API_BASE, ''])); // unique
  let last = '';

  for (const base of bases) {
    const url = joinUrl(base, path);
    try {
      const res = await fetch(url, options);
      if (res.status !== 404) return res; // endpoint exists
      last = `404 at ${url}`;
    } catch (e) {
      last = e?.message || String(e);
    }
  }

  throw new Error(`API request failed (${last})`);
}

/* =========================================================
   Event resolver
   - Uses data-ticket if present (BEST)
   - Otherwise resolves from URL
========================================================= */
const CATALOG = {
  race_5k:  { id: 1, name: '5KM Fun Run',             price: 5  },
  race_10k: { id: 2, name: '10KM Challenge',          price: 10 },
  race_15k: { id: 3, name: '15KM Race',               price: 15 },
  race_21k: { id: 4, name: '21KM Marathon',           price: 20 },
  corp:     { id: 5, name: 'Corporate-School-Teams',  price: 20 },
};

function getEventFromPath(pathname = '') {
  const p = String(pathname).toLowerCase();

  if (p.includes('5-km') || p.includes('5km')) return CATALOG.race_5k;
  if (p.includes('10-km') || p.includes('10km')) return CATALOG.race_10k;
  if (p.includes('15-km') || p.includes('15km')) return CATALOG.race_15k;
  if (p.includes('21-km') || p.includes('21km')) return CATALOG.race_21k;
  if (p.includes('corporate') || p.includes('team')) return CATALOG.corp;

  return CATALOG.race_5k;
}

/* =========================================================
   UI: Mobile menu, dropdown, search
========================================================= */
ready(() => {
  // Right off-canvas menu
  (() => {
    const triggers = [document.getElementById('mobileMenuBtn'), document.getElementById('menuBtn')].filter(Boolean);
    const panel = document.getElementById('mobileMenu');
    if (!triggers.length || !panel) return;

    const backdrop = ensureBackdrop();
    const closeBtn = document.getElementById('mobileMenuClose');
    const isOpen = () => panel.classList.contains('translate-x-0');

    function openMenu() {
      panel.classList.remove('hidden', 'translate-x-full');
      panel.classList.add('translate-x-0');
      backdrop.classList.remove('pointer-events-none', 'opacity-0');
      triggers.forEach((b) => b.setAttribute('aria-expanded', 'true'));
      lockScroll(true);
    }
    function closeMenu() {
      panel.classList.add('translate-x-full');
      panel.classList.remove('translate-x-0');
      backdrop.classList.add('opacity-0');
      setTimeout(() => {
        backdrop.classList.add('pointer-events-none');
        panel.classList.add('hidden');
      }, 300);
      triggers.forEach((b) => b.setAttribute('aria-expanded', 'false'));
      lockScroll(false);
    }

    triggers.forEach((b) => b.addEventListener('click', () => (isOpen() ? closeMenu() : openMenu())));
    closeBtn && closeBtn.addEventListener('click', closeMenu);
    backdrop.addEventListener('click', closeMenu);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) closeMenu(); });
    panel.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
  })();

  // (+) dropdown
  (() => {
    const btn = document.getElementById('addMenuBtn');
    const menu = document.getElementById('addMenu');
    if (!btn || !menu) return;

    const hide = () => {
      if (!menu.classList.contains('hidden')) {
        menu.classList.add('hidden');
        btn.setAttribute('aria-expanded', 'false');
      }
    };

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = !menu.classList.contains('hidden');
      menu.classList.toggle('hidden', open);
      btn.setAttribute('aria-expanded', String(!open));
    });

    document.addEventListener('click', (e) => { if (!menu.contains(e.target) && !btn.contains(e.target)) hide(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  })();

  // Search toggle
  (() => {
    const searchBtn = document.getElementById('searchBtn');
    const searchBox = document.getElementById('searchBox');
    if (!searchBtn || !searchBox) return;

    searchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      searchBox.classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
      if (!searchBox.contains(e.target) && !searchBtn.contains(e.target)) searchBox.classList.add('hidden');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') searchBox.classList.add('hidden');
    });
  })();
});

/* =========================================================
   Ticket Modal (OPEN + CLOSE + Register -> Attendee)
========================================================= */
const TicketUI = (() => {
  function getUI() {
    const modal = document.getElementById('ticketModal');
    if (!modal) return null;
    return {
      modal,
      panel: modal.querySelector('[data-modal-panel]'),
      nameEl: document.getElementById('ticketName'),
      priceEl: document.getElementById('ticketPrice'),
      qtyEl: document.getElementById('ticketQty'),
    };
  }

  // NEW: safe number parser for price
  function toNumPrice(p) {
    return parseFloat(String(p ?? "0").replace(/[^0-9.]/g, "")) || 0;
  }

  // NEW: update UI total = unit * qty
  function updateTotal(ui) {
    const unit = Number(ui.modal.dataset.unitPrice || 0);
    const qty = Number(ui.qtyEl?.value || 1);
    if (ui.priceEl) ui.priceEl.textContent = money(unit * qty);
  }

  let lastFocusEl = null;

  function open(data = {}) {
    const ui = getUI();
    if (!ui) return;

    const ev = { ...getEventFromPath(window.location.pathname), ...data };

    if (ui.nameEl) ui.nameEl.textContent = ev.name || 'Event';

    // NEW: store unit price, reset qty, then show TOTAL
    ui.modal.dataset.ticket = JSON.stringify(ev);
    ui.modal.dataset.unitPrice = String(toNumPrice(ev.price));
    if (ui.qtyEl) ui.qtyEl.value = "1";
    updateTotal(ui);

    lastFocusEl = document.activeElement;
    ui.modal.classList.remove('hidden');

    if (ui.panel) {
      requestAnimationFrame(() => {
        ui.panel.classList.remove('opacity-0', 'scale-95');
        ui.panel.classList.add('opacity-100', 'scale-100');
      });
    }
    lockScroll(true);
    setTimeout(() => { ui.qtyEl && ui.qtyEl.focus(); }, 60);
  }

  function close() {
    const ui = getUI();
    if (!ui) return;

    if (ui.panel) {
      ui.panel.classList.add('opacity-0', 'scale-95');
      ui.panel.classList.remove('opacity-100', 'scale-100');
    }
    setTimeout(() => {
      ui.modal.classList.add('hidden');
      lockScroll(false);
      if (lastFocusEl) lastFocusEl.focus();
    }, 180);
  }

  // open ticket modal from any [data-register-open]
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-register-open]');
    if (!trigger) return;

    e.preventDefault();
    let data = {};
    try { data = JSON.parse(trigger.getAttribute('data-ticket') || '{}'); } catch {}
    open(data);
  });

  // NEW: live update when qty changes
  document.addEventListener('change', (e) => {
    if (!e.target.closest('#ticketQty')) return;
    const ui = getUI();
    if (!ui) return;
    if (ui.modal.classList.contains('hidden')) return;
    updateTotal(ui);
  });

  // close ticket modal
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-modal-close]')) close();
  });

  document.addEventListener('keydown', (e) => {
    const ui = getUI();
    if (!ui) return;
    if (e.key === 'Escape' && !ui.modal.classList.contains('hidden')) close();
  });

  // ✅ Register button inside ticket modal -> open attendee modal
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('#ticketSubmit');
    if (!btn) return;

    e.preventDefault();

    const ui = getUI();
    if (!ui) return;

    let ev = {};
    try { ev = JSON.parse(ui.modal.dataset.ticket || '{}'); } catch {}

    // OPTIONAL (recommended): pass qty + total forward
    const unit = Number(ui.modal.dataset.unitPrice || 0);
    const qty = Number(ui.qtyEl?.value || 1);
    ev.qty = qty;
    ev.total = Number((unit * qty).toFixed(2));

    close();

    if (window.Attendees && typeof window.Attendees.open === 'function') {
      window.Attendees.open(ev);
      return;
    }

    alert('Attendee modal not found on this page (missing #attendeeModal).');
  });

  return { open, close };
})();




/* =========================================================
   Attendee Modal (FIXED + CLICKABLE SUBMIT)
   - Submit ALWAYS clickable (never disabled by validation)
   - Validates ALL fields on submit click + inline errors
   - Email MUST end with @gmail.com
   - Fixes DOB/email "type twice" by clearing custom validity + listening to input/change/blur
   - Prevents double-submit / duplicate handlers
========================================================= */
(() => {
  // fallbacks
  const readyFn =
    typeof window.ready === "function"
      ? window.ready
      : (fn) => {
          if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", fn, { once: true });
          } else fn();
        };

  const lockScrollFn =
    typeof window.lockScroll === "function"
      ? window.lockScroll
      : (on) => document.documentElement.classList.toggle("overflow-hidden", !!on);

  const apiFetchFn =
    typeof window.apiFetch === "function"
      ? window.apiFetch
      : async (path, options) => {
          const bases = ["/api", ""];
          let last = "";
          for (const base of bases) {
            const url =
              (base ? base.replace(/\/+$/, "") : "") +
              "/" +
              String(path || "").replace(/^\/+/, "");
            try {
              const res = await fetch(url, options);
              if (res.status !== 404) return res;
              last = `404 at ${url}`;
            } catch (e) {
              last = e?.message || String(e);
            }
          }
          throw new Error(`API request failed (${last})`);
        };

  const getEventFromPathFn =
    typeof window.getEventFromPath === "function"
      ? window.getEventFromPath
      : () => ({ id: 1, name: "Event", price: 0 });

  window.Attendees = window.Attendees || {};

  readyFn(() => {
    const modal = document.getElementById("attendeeModal");
    if (!modal) return;

    const panel = modal.querySelector("[data-attendee-panel]");
    const closeEls = modal.querySelectorAll("[data-attendee-close]");
    const titleName = document.getElementById("attendeeTicketName");
    const form = document.getElementById("attendeeForm");
    const submitBtn = document.getElementById("attendeeSubmit");
    if (!form || !submitBtn) return;

    // ✅ prevent double-binding if script is included twice
    if (submitBtn.dataset.bound === "1") return;
    submitBtn.dataset.bound = "1";

    const submitLabel = (submitBtn.dataset.label || submitBtn.textContent || "Go to Payment").trim();

    let lastFocus = null;
    let isSubmitting = false;

    const dobInput = form.querySelector('[name="dob"]');
    const phoneInput = form.querySelector('[name="contact"]');
    const emailInput = form.querySelector('[name="email"]');
    const ageCatInput = form.querySelector('[name="age_category"]');
    const termsInput = form.querySelector("#terms") || form.querySelector('[name="terms"]');

    const fields = Array.from(form.querySelectorAll("input, select, textarea")).filter(
      (el) => el && !el.disabled
    );

    /* ---------- UI: per-field inline errors ---------- */
    function fieldKey(el) {
      return el?.name || el?.id || "field";
    }

    function ensureErrorEl(el) {
      const wrap = el.closest("div") || el.parentElement;
      if (!wrap) return null;

      const key = fieldKey(el);
      let p = wrap.querySelector(`[data-field-error-for="${CSS.escape(key)}"]`);

      if (!p) {
        p = document.createElement("p");
        p.setAttribute("data-field-error-for", key);
        p.className = "mt-1 text-xs text-red-600 hidden";
        wrap.appendChild(p);
      }
      return p;
    }

    function setFieldError(el, msg) {
      if (!el) return;
      el.classList.add("border-red-400", "ring-2", "ring-red-200");
      el.setAttribute("aria-invalid", "true");

      const p = ensureErrorEl(el);
      if (p) {
        p.textContent = msg || "Please check this field.";
        p.classList.remove("hidden");
      }
    }

    function clearFieldError(el) {
      if (!el) return;
      el.classList.remove("border-red-400", "ring-2", "ring-red-200");
      el.removeAttribute("aria-invalid");

      const p = ensureErrorEl(el);
      if (p) {
        p.textContent = "";
        p.classList.add("hidden");
      }
    }

    function clearAllErrors() {
      fields.forEach((el) => {
        if (!el) return;
        el.setCustomValidity(""); // ✅ important for "type twice" bug
        clearFieldError(el);
      });
    }

    /* ---------- Date helpers ---------- */
    function toYMD(d) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }

    function calcAgeFromYMD(dobStr) {
      if (!dobStr) return null;
      const d = new Date(dobStr + "T00:00:00");
      if (Number.isNaN(d.getTime())) return null;

      const today = new Date();
      let age = today.getFullYear() - d.getFullYear();
      const m = today.getMonth() - d.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
      return age;
    }

    // DOB max = today - 15 years
    (function initDobMax() {
      if (!dobInput) return;
      const d = new Date();
      d.setFullYear(d.getFullYear() - 15);
      dobInput.max = toYMD(d);
    })();

    /* ---------- Custom validations (DO NOT disable button) ---------- */
    function validateDob15Plus() {
      if (!dobInput) return true;
      dobInput.setCustomValidity("");

      const v = (dobInput.value || "").trim();
      if (!v) return true; // let "required" handle empty

      const age = calcAgeFromYMD(v);
      if (age === null) {
        dobInput.setCustomValidity("Please enter a valid Date of Birth.");
        return false;
      }
      if (age < 15) {
        dobInput.setCustomValidity("You must be 15 years or older to register.");
        return false;
      }
      return true;
    }

    function normalizeZwPhone(raw) {
      let v = (raw || "").trim();
      v = v.replace(/[^\d+]/g, "");

      if (/^0\d+$/.test(v)) v = "+263" + v.slice(1);
      if (/^263\d+$/.test(v)) v = "+" + v;

      if (!/^\+2637\d{8}$/.test(v)) return null;
      return v;
    }

    function validatePhone({ normalize = false } = {}) {
      if (!phoneInput) return true;
      phoneInput.setCustomValidity("");

      const v = (phoneInput.value || "").trim();
      if (!v) return true; // let "required" handle empty

      const normalized = normalizeZwPhone(v);
      if (!normalized) {
        phoneInput.setCustomValidity("Enter a valid number: 077xxxxxxx or +2637xxxxxxxx.");
        return false;
      }
      if (normalize) phoneInput.value = normalized;
      return true;
    }

    // ✅ Gmail only
    function validateEmailGmailOnly() {
      if (!emailInput) return true;
      emailInput.setCustomValidity("");

      const v = (emailInput.value || "").trim();
      if (!v) return true; // let "required" handle empty

      const ok = /^[^\s@]+@gmail\.com$/i.test(v);
      if (!ok) {
        emailInput.setCustomValidity("Email must end with @gmail.com (e.g. name@gmail.com).");
        return false;
      }
      return true;
    }

    function parseAgeCategory(val) {
      const s = String(val || "").trim();
      let m = s.match(/(\d{1,3})\s*-\s*(\d{1,3})/);
      if (m) return { min: Number(m[1]), max: Number(m[2]) };
      m = s.match(/(\d{1,3})\s*\+/);
      if (m) return { min: Number(m[1]), max: Infinity };
      return null;
    }

    function validateAgeCategoryMatchesDob() {
      if (!ageCatInput || !dobInput) return true;
      ageCatInput.setCustomValidity("");

      const cat = (ageCatInput.value || "").trim();
      if (!cat) return true; // required handles empty

      const dob = (dobInput.value || "").trim();
      if (!dob) return true; // required handles empty

      const age = calcAgeFromYMD(dob);
      const range = parseAgeCategory(cat);
      if (!range || age === null) return true;

      if (age < range.min || age > range.max) {
        ageCatInput.setCustomValidity(`Your DOB gives age ${age}. Choose correct category (${cat}).`);
        return false;
      }
      return true;
    }

    function validateTerms() {
      if (!termsInput) return true;
      termsInput.setCustomValidity("");
      if (termsInput.required && !termsInput.checked) {
        termsInput.setCustomValidity("You must agree to the Terms & Conditions.");
        return false;
      }
      return true;
    }

    function applyAllCustomValidations({ normalizePhone = false } = {}) {
      const a = validateDob15Plus();
      const b = validatePhone({ normalize: normalizePhone });
      const c = validateEmailGmailOnly();
      const d = validateAgeCategoryMatchesDob();
      const e = validateTerms();
      return a && b && c && d && e;
    }

    /* ---------- Validate all fields + optionally show inline errors ---------- */
    function runAllValidation({ normalizePhone = false, showErrors = false } = {}) {
      applyAllCustomValidations({ normalizePhone });

      let ok = true;

      for (const el of fields) {
        if (!el) continue;

        // only clear visuals when showing errors, to avoid flicker
        if (!showErrors) clearFieldError(el);

        if (!el.checkValidity()) {
          ok = false;
          if (showErrors) setFieldError(el, el.validationMessage);
        } else {
          if (showErrors) clearFieldError(el);
        }
      }

      // ✅ button ALWAYS clickable (unless currently submitting)
      submitBtn.disabled = isSubmitting; // only true during network call
      submitBtn.textContent = isSubmitting ? "Submitting..." : submitLabel;
      submitBtn.classList.toggle("opacity-50", isSubmitting);
      submitBtn.classList.toggle("cursor-not-allowed", isSubmitting);

      return ok;
    }

    // ✅ Listen to EVERYTHING (fixes date/email not triggering until second try)
    form.addEventListener("input", () => runAllValidation(), true);
    form.addEventListener("change", () => runAllValidation(), true);

    // On blur: normalize phone + trim email + show field error immediately if invalid
    form.addEventListener(
      "blur",
      (e) => {
        const el = e.target;
        if (!(el instanceof HTMLElement)) return;

        // clear any old custom validity for this field first (important)
        if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
          el.setCustomValidity("");
        }

        if (el === phoneInput) validatePhone({ normalize: true });
        if (el === emailInput) emailInput.value = (emailInput.value || "").trim();

        if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
          if (!el.checkValidity()) setFieldError(el, el.validationMessage);
          else clearFieldError(el);
        }

        runAllValidation();
      },
      true
    );

    /* ---------- Modal open/close ---------- */
    function openAttendeeModal(data = {}) {
      const ev = { ...getEventFromPathFn(window.location.pathname), ...data };

      if (titleName) titleName.textContent = ev.name || "Event";
      submitBtn.dataset.event = JSON.stringify(ev);

      isSubmitting = false;
      clearAllErrors();

      modal.classList.remove("hidden");
      if (panel) {
        requestAnimationFrame(() => {
          panel.classList.remove("opacity-0", "scale-95");
          panel.classList.add("opacity-100", "scale-100");
        });
      }

      lastFocus = document.activeElement;
      lockScrollFn(true);

      // run a few times to catch autofill / date pickers that don't fire input
      requestAnimationFrame(() => runAllValidation());
      setTimeout(() => runAllValidation(), 120);
      setTimeout(() => runAllValidation(), 450);
    }

    function closeAttendeeModal() {
      if (panel) {
        panel.classList.add("opacity-0", "scale-95");
        panel.classList.remove("opacity-100", "scale-100");
      }
      setTimeout(() => {
        modal.classList.add("hidden");
        lockScrollFn(false);
        if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
      }, 180);
    }

    window.Attendees.open = openAttendeeModal;
    window.Attendees.close = closeAttendeeModal;

    closeEls.forEach((btn) => btn.addEventListener("click", closeAttendeeModal));
    modal.addEventListener("click", (e) => {
      if (e.target && e.target.hasAttribute && e.target.hasAttribute("data-attendee-close")) closeAttendeeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.classList.contains("hidden")) closeAttendeeModal();
    });

    /* ---------- safer server error text ---------- */
    async function getErrorText(res) {
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      try {
        if (ct.includes("application/json")) {
          const j = await res.json();
          return j?.detail || j?.message || JSON.stringify(j);
        }
        let t = await res.text();
        t = t.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
        if (t.length > 180) t = t.slice(0, 180) + "...";
        return t || res.statusText || "Unknown error";
      } catch {
        return res.statusText || "Unknown error";
      }
    }

    /* ---------- Submit ---------- */
    submitBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      if (isSubmitting) return;

      // ✅ validate + SHOW inline errors
      const ok = runAllValidation({ normalizePhone: true, showErrors: true });

      if (!ok) {
        const firstBad = form.querySelector(":invalid");
        if (firstBad) {
          firstBad.scrollIntoView({ behavior: "smooth", block: "center" });
          firstBad.focus({ preventScroll: true });
        }
        return;
      }

      // ✅ now submit
      isSubmitting = true;
      runAllValidation();

      const ev = JSON.parse(submitBtn.dataset.event || "{}");
      const formData = Object.fromEntries(new FormData(form).entries());

      try {
        // 1) create/get user
        const userRes = await apiFetchFn("/user/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formData.full_name,
            email: (formData.email || "").trim(),
            phone_number: phoneInput ? phoneInput.value : formData.contact,
          }),
        });

        if (!userRes.ok) {
          throw new Error(`User creation failed (${userRes.status}): ${await getErrorText(userRes)}`);
        }

        const user = await userRes.json();

        // 2) register
        const regRes = await apiFetchFn("/register/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: user.id,
            event_id: ev.id || 1,
            id_number: formData.id_number || "N/A",
            dob: dobInput ? dobInput.value : formData.dob,
            gender: formData.gender || "Other",
            nationality: formData.nationality || "Zimbabwean",
            emergency_contact: formData.emergency || (phoneInput ? phoneInput.value : formData.contact) || "N/A",
            club: formData.club || null,
            tshirt_size: formData.tshirt_size || "M",
            dietary: formData.dietary || null,
            medications: formData.medications || null,
            age_category: formData.age_category || "",
            terms: termsInput ? !!termsInput.checked : true,
            status: "pending",
          }),
        });

        if (regRes.status === 409) {
          alert("⚠️ User already registered.");
          return;
        }

        if (!regRes.ok) {
          throw new Error(`Registration failed (${regRes.status}): ${await getErrorText(regRes)}`);
        }

        const registration = await regRes.json();
        const regId = registration.registration_id || registration.id || "N/A";
        alert(`✅ Registration successful! Registration ID: ${regId}`);

        // 3) paynow redirect
       // get qty from select (default 1)
const qty = Number(document.getElementById("ticketQty")?.value || 1);

// parse price safely (works if ev.price is "10", 10, "$10", "10.00")
const basePrice = parseFloat(String(ev.price ?? "0").replace(/[^0-9.]/g, "")) || 0;

// multiply
const amount = Number((basePrice * qty).toFixed(2));

if (!amount || amount <= 0) {
  alert("Payment amount not set for this event.");
  return;
}

const reference =
  `The_Ridge_${(ev.name || "EVENT").replace(/\s+/g, "_").toUpperCase()}_${Date.now()}`;

const redirectUrl =
  `/paynow/create?amount=${encodeURIComponent(amount)}` +
  `&qty=${encodeURIComponent(qty)}` +
  `&email=${encodeURIComponent((formData.email || "").trim())}` +
  `&reference=${encodeURIComponent(reference)}`;

window.open(redirectUrl, "_blank");
closeAttendeeModal();

        alert("Registration failed: " + (err?.message || err));
      } finally {
        isSubmitting = false;
        runAllValidation();
      }
    });

    // initial state: clickable
    runAllValidation();
  });
})();



/* =========================================================
   Slick Carousel
========================================================= */
ready(() => {
  setTimeout(() => {
    if (typeof jQuery !== 'undefined' && typeof jQuery.fn.slick !== 'undefined') {
      if (jQuery('.customer-logos').length) {
        jQuery('.customer-logos').slick({
          slidesToShow: 6,
          slidesToScroll: 1,
          autoplay: true,
          autoplaySpeed: 1500,
          arrows: false,
          dots: false,
          pauseOnHover: false,
          responsive: [
            { breakpoint: 992, settings: { slidesToShow: 4 } },
            { breakpoint: 768, settings: { slidesToShow: 3 } },
            { breakpoint: 576, settings: { slidesToShow: 2 } },
          ],
        });
      }
    }
  }, 1000);
});
