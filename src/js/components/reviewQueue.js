/**
 * Review Queue — District Approval Workflow
 *
 * Stores officer-submitted village proposals in localStorage.
 * Each submission has a status: PENDING | APPROVED | REJECTED | CLARIFICATION
 *
 * Two roles:
 *   - GP Officer: submits a village, sees their submission's status
 *   - District Reviewer: PIN-gated tab showing all pending proposals with
 *     Approve / Reject / Request Clarification controls
 */

const STORE_KEY   = 'RRCI_SUBMISSIONS_v1';
const REVIEW_PIN  = 'RDPR2024';          // Hardcoded PIN for district reviewer
const TIER_ORDER  = { CRITICAL: 0, HIGH: 1, MODERATE: 2, LOW: 3 };

/* ── Storage helpers ───────────────────────────────────────── */

export function getAllSubmissions() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); }
  catch { return []; }
}

function saveAll(subs) {
  localStorage.setItem(STORE_KEY, JSON.stringify(subs));
}

export function saveSubmission(village) {
  const subs = getAllSubmissions();
  const code = generateCode(village);
  const existing = subs.findIndex(s => s.code === code);

  const entry = {
    code,
    submittedAt:  new Date().toISOString(),
    status:       'PENDING',
    reviewNote:   '',
    reviewedAt:   null,
    village: {
      id:          village.id,
      name:        village.name,
      taluk:       village.taluk,
      district:    village.district,
      population:  village.population,
      primaryCrop: village.primaryCrop,
      roadLength:  village.roadLengthKm,
      terrain:     village.terrain,
      estCost:     village.estCostLakhs,
      maiScore:    village.metrics?.maiScore?.toFixed(1),
      casScore:    village.metrics?.accessibility?.current?.toFixed(1),
      roi:         village.metrics?.roiPerCrore?.toFixed(1),
      benefit10yr: village.metrics?.tenYearBenefitLakhs?.toFixed(0),
      urgency:     computeUrgency(village),
      tier:        computeTier(village),
    }
  };

  if (existing >= 0) subs[existing] = entry;
  else subs.unshift(entry);

  saveAll(subs);
  return code;
}

export function updateStatus(code, status, note = '') {
  const subs = getAllSubmissions();
  const idx = subs.findIndex(s => s.code === code);
  if (idx < 0) return false;
  subs[idx].status      = status;
  subs[idx].reviewNote  = note;
  subs[idx].reviewedAt  = new Date().toISOString();
  saveAll(subs);
  return true;
}

export function getSubmission(code) {
  return getAllSubmissions().find(s => s.code === code) || null;
}

/* ── Helpers ────────────────────────────────────────────────── */

function generateCode(v) {
  const dist = (v.district || 'XX').substring(0, 3).toUpperCase();
  const name = (v.name || 'VIL').replace(/\s+/g, '').substring(0, 4).toUpperCase();
  const ts   = Date.now().toString().slice(-5);
  return `KA-${dist}-${name}-${ts}`;
}

function computeUrgency(v) {
  const m = v.metrics;
  if (!m) return 0;
  const cas = m.accessibility?.current || 0;
  return (
    ((100 - cas) / 100 * 35) +
    (m.maiScore / 100 * 30) +
    (Math.min(100, m.roiPerCrore) / 100 * 20) +
    (Math.min(120, v.monsoonIsolationDays || 0) / 120 * 15)
  );
}

function computeTier(v) {
  const u = computeUrgency(v);
  if (u >= 65) return 'CRITICAL';
  if (u >= 45) return 'HIGH';
  if (u >= 30) return 'MODERATE';
  return 'LOW';
}

/* ── District Review Tab ────────────────────────────────────── */

let _pinUnlocked = false;

export function setupReviewTab() {
  renderReviewTab();
}

function renderReviewTab() {
  const container = document.getElementById('reviewTabContainer');
  if (!container) return;

  if (!_pinUnlocked) {
    container.innerHTML = renderPinGate();
    bindPinGate();
    return;
  }

  renderSubmissionList(container);
}

/* ── PIN gate ────────────────────────────────────────────────── */

function renderPinGate() {
  return `
    <div style="max-width:420px;margin:3rem auto;text-align:center;">
      <div style="font-size:2.5rem;margin-bottom:1rem;">🔒</div>
      <div style="font-family:var(--font-display);font-size:1.6rem;letter-spacing:.04em;color:var(--ink);margin-bottom:.35rem;">DISTRICT REVIEWER ACCESS</div>
      <p style="font-size:.82rem;color:var(--text-2);margin-bottom:1.75rem;line-height:1.6;">
        This area is for District Collectors, TDOs, and RDPR officers only.<br>
        Enter the district reviewer PIN to access pending proposals.
      </p>
      <input id="rev-pin-input" type="password" maxlength="8"
        placeholder="Enter PIN"
        style="width:100%;padding:.75rem 1rem;font-size:1rem;border:2px solid var(--border);font-family:var(--font-mono);letter-spacing:.2em;text-align:center;background:#fff;outline:none;margin-bottom:.75rem;" />
      <div id="rev-pin-error" style="color:#E8533A;font-size:.78rem;min-height:1.2em;margin-bottom:.5rem;"></div>
      <button id="rev-pin-submit" class="owf-btn owf-btn--primary" style="width:100%;">Unlock Reviewer Dashboard →</button>
      <p style="font-size:.72rem;color:var(--text-2);margin-top:1.25rem;line-height:1.6;">
        PIN is provided by your RDPR district nodal officer.<br>
        For demo purposes: use the district standard PIN.
      </p>
    </div>`;
}

function bindPinGate() {
  const btn   = document.getElementById('rev-pin-submit');
  const input = document.getElementById('rev-pin-input');
  const err   = document.getElementById('rev-pin-error');
  if (!btn || !input) return;

  const attempt = () => {
    if (input.value.trim() === REVIEW_PIN) {
      _pinUnlocked = true;
      renderSubmissionList(document.getElementById('reviewTabContainer'));
    } else {
      err.textContent = '⚠ Incorrect PIN. Please contact your RDPR nodal officer.';
      input.value = '';
      input.focus();
    }
  };

  btn.addEventListener('click', attempt);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') attempt(); });
}

/* ── Submission list ─────────────────────────────────────────── */

function renderSubmissionList(container) {
  const subs = getAllSubmissions();

  // Sort: Critical first, then by submission date newest-first within tier
  const sorted = [...subs].sort((a, b) => {
    const ta = TIER_ORDER[a.village.tier] ?? 4;
    const tb = TIER_ORDER[b.village.tier] ?? 4;
    if (ta !== tb) return ta - tb;
    return new Date(b.submittedAt) - new Date(a.submittedAt);
  });

  const pending   = sorted.filter(s => s.status === 'PENDING');
  const reviewed  = sorted.filter(s => s.status !== 'PENDING');

  container.innerHTML = `
    <div style="padding-bottom:3rem;">

      <!-- Header strip -->
      <div style="background:var(--ink);color:#fff;padding:1.5rem 2rem;margin-bottom:2rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;">
        <div>
          <div style="font-size:.7rem;font-weight:800;text-transform:uppercase;letter-spacing:.12em;color:var(--coral);margin-bottom:.35rem;">District RDPR — Reviewer Dashboard</div>
          <h2 style="font-family:var(--font-display);font-size:1.9rem;letter-spacing:.04em;line-height:1.1;">VILLAGE PROPOSALS<br>AWAITING REVIEW</h2>
        </div>
        <div style="display:flex;gap:.75rem;align-items:center;flex-wrap:wrap;">
          <div style="text-align:center;padding:.6rem 1rem;background:rgba(255,255,255,.1);">
            <div style="font-family:var(--font-display);font-size:1.6rem;color:var(--coral);">${pending.length}</div>
            <div style="font-size:.65rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em;margin-top:.1rem;">Pending</div>
          </div>
          <div style="text-align:center;padding:.6rem 1rem;background:rgba(255,255,255,.1);">
            <div style="font-family:var(--font-display);font-size:1.6rem;color:#7EC8A0;">${subs.filter(s=>s.status==='APPROVED').length}</div>
            <div style="font-size:.65rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em;margin-top:.1rem;">Approved</div>
          </div>
          <div style="text-align:center;padding:.6rem 1rem;background:rgba(255,255,255,.1);">
            <div style="font-family:var(--font-display);font-size:1.6rem;color:#E8533A;">${subs.filter(s=>s.status==='REJECTED').length}</div>
            <div style="font-size:.65rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em;margin-top:.1rem;">Rejected</div>
          </div>
          <button id="rev-lock-btn" style="background:transparent;border:1px solid rgba(255,255,255,.3);color:#D4D0C8;padding:.4rem .8rem;font-size:.72rem;cursor:pointer;font-weight:700;">🔒 Lock</button>
        </div>
      </div>

      <!-- Pending proposals -->
      ${pending.length === 0
        ? `<div style="text-align:center;padding:3rem;color:var(--text-2);font-size:.9rem;">
             ✓ No pending proposals. All submissions have been reviewed.
           </div>`
        : `<div style="font-size:.7rem;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--text-2);padding:0 2rem;margin-bottom:1rem;">
             Pending Review — ${pending.length} proposal${pending.length !== 1 ? 's' : ''}
           </div>
           <div class="rev-card-list">
             ${pending.map(s => renderCard(s, true)).join('')}
           </div>`
      }

      <!-- Reviewed proposals -->
      ${reviewed.length > 0 ? `
        <div style="font-size:.7rem;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--text-2);padding:0 2rem;margin:2rem 0 1rem;">
          Reviewed — ${reviewed.length} proposal${reviewed.length !== 1 ? 's' : ''}
        </div>
        <div class="rev-card-list">
          ${reviewed.map(s => renderCard(s, false)).join('')}
        </div>` : ''}

    </div>`;

  bindReviewActions();

  document.getElementById('rev-lock-btn')?.addEventListener('click', () => {
    _pinUnlocked = false;
    renderReviewTab();
  });
}

/* ── Single proposal card ────────────────────────────────────── */

function renderCard(sub, showActions) {
  const v = sub.village;
  const tier = v.tier || 'LOW';
  const tierColors = {
    CRITICAL: { fg: '#E8533A', bg: '#FFF3F0', label: '🔴 CRITICAL' },
    HIGH:     { fg: '#C08000', bg: '#FFFBF0', label: '🟠 HIGH' },
    MODERATE: { fg: '#2A6B50', bg: '#F0F8F4', label: '🟢 MODERATE' },
    LOW:      { fg: '#5A5650', bg: '#EFEFEB', label: '⚪ LOW' },
  };
  const tc = tierColors[tier] || tierColors.LOW;

  const statusBadge = {
    PENDING:       '<span class="rev-badge rev-badge--pending">⏳ Pending</span>',
    APPROVED:      '<span class="rev-badge rev-badge--approved">✓ Approved</span>',
    REJECTED:      '<span class="rev-badge rev-badge--rejected">✗ Rejected</span>',
    CLARIFICATION: '<span class="rev-badge rev-badge--clarify">❓ Clarification Needed</span>',
  }[sub.status] || '';

  const reviewedLine = sub.reviewedAt
    ? `<div style="font-size:.72rem;color:var(--text-2);margin-top:.5rem;">
         Reviewed ${formatDate(sub.reviewedAt)}
         ${sub.reviewNote ? ` · <em>"${sub.reviewNote}"</em>` : ''}
       </div>`
    : '';

  return `
    <div class="rev-card" data-code="${sub.code}">
      <!-- Left: priority stripe -->
      <div class="rev-card-stripe" style="background:${tc.fg};"></div>

      <!-- Main content -->
      <div class="rev-card-body">
        <div class="rev-card-top">
          <div>
            <div class="rev-card-name">${v.name}</div>
            <div class="rev-card-loc">${v.taluk} Taluk · ${v.district} Dist · <span style="font-family:var(--font-mono);font-size:.72rem;">${sub.code}</span></div>
          </div>
          <div style="display:flex;gap:.5rem;align-items:flex-start;flex-wrap:wrap;justify-content:flex-end;">
            <span style="background:${tc.bg};color:${tc.fg};font-size:.68rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em;padding:.2rem .55rem;border:1px solid ${tc.fg};">${tc.label}</span>
            ${statusBadge}
          </div>
        </div>

        <!-- Metrics row -->
        <div class="rev-metrics-row">
          <div class="rev-metric"><span class="rev-metric-val">${v.population?.toLocaleString()}</span><span class="rev-metric-label">Population</span></div>
          <div class="rev-metric"><span class="rev-metric-val" style="color:var(--coral);">${v.maiScore}</span><span class="rev-metric-label">MAI Score</span></div>
          <div class="rev-metric"><span class="rev-metric-val">${v.casScore}</span><span class="rev-metric-label">CAS Score</span></div>
          <div class="rev-metric"><span class="rev-metric-val" style="color:#2A6B50;">${v.roi}x</span><span class="rev-metric-label">10-yr ROI</span></div>
          <div class="rev-metric"><span class="rev-metric-val">₹${v.estCost}L</span><span class="rev-metric-label">Est. Cost</span></div>
          <div class="rev-metric"><span class="rev-metric-val">₹${v.benefit10yr}L</span><span class="rev-metric-label">10-yr Benefit</span></div>
        </div>

        <div style="font-size:.75rem;color:var(--text-2);margin:.5rem 0;">
          ${v.primaryCrop} · ${v.roadLength} km road · ${v.terrain} terrain · Submitted ${formatDate(sub.submittedAt)}
        </div>

        ${reviewedLine}

        ${showActions ? `
          <!-- Review actions -->
          <div class="rev-actions-row">
            <input class="rev-note-input" data-code="${sub.code}" type="text"
              placeholder="Optional reviewer note (shown to GP officer)…"
              maxlength="200" />
            <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem;">
              <button class="rev-action-btn rev-action-btn--approve" data-code="${sub.code}" data-action="APPROVED">✓ Approve</button>
              <button class="rev-action-btn rev-action-btn--clarify" data-code="${sub.code}" data-action="CLARIFICATION">❓ Request Clarification</button>
              <button class="rev-action-btn rev-action-btn--reject"  data-code="${sub.code}" data-action="REJECTED">✗ Reject</button>
            </div>
          </div>` : ''}
      </div>
    </div>`;
}

/* ── Bind review action buttons ──────────────────────────────── */

function bindReviewActions() {
  document.querySelectorAll('.rev-action-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const code   = btn.dataset.code;
      const action = btn.dataset.action;
      const noteEl = document.querySelector(`.rev-note-input[data-code="${code}"]`);
      const note   = noteEl?.value?.trim() || '';

      updateStatus(code, action, note);

      // Visual feedback before re-render
      const card = document.querySelector(`.rev-card[data-code="${code}"]`);
      if (card) {
        card.style.opacity = '0.5';
        card.style.transition = 'opacity .3s';
      }
      setTimeout(() => renderSubmissionList(document.getElementById('reviewTabContainer')), 350);
    });
  });
}

/* ── Status badge renderer (used by officer workflow) ────────── */

export function renderStatusBadge(code) {
  const sub = getSubmission(code);
  if (!sub) return '';

  const configs = {
    PENDING: {
      bg: '#FFFBF0', border: '#C08000', color: '#C08000',
      icon: '⏳', label: 'PENDING REVIEW',
      msg: 'Your submission is in the district review queue. The TDO or District Collector will evaluate it shortly.'
    },
    APPROVED: {
      bg: '#F0F8F4', border: '#2A6B50', color: '#2A6B50',
      icon: '✅', label: 'APPROVED',
      msg: sub.reviewNote
        ? `Your village proposal has been approved. Reviewer note: "${sub.reviewNote}"`
        : 'Your village proposal has been approved for further evaluation under PMGSY-IV / State Road Fund.'
    },
    REJECTED: {
      bg: '#FFF3F0', border: '#E8533A', color: '#E8533A',
      icon: '❌', label: 'NOT APPROVED',
      msg: sub.reviewNote
        ? `Your proposal was not approved at this stage. Reviewer note: "${sub.reviewNote}"`
        : 'Your proposal was not approved at this stage. You may resubmit with updated information.'
    },
    CLARIFICATION: {
      bg: '#F0F4FF', border: '#4A6FBF', color: '#4A6FBF',
      icon: '❓', label: 'CLARIFICATION NEEDED',
      msg: sub.reviewNote
        ? `The reviewer needs more information before deciding. Note: "${sub.reviewNote}"`
        : 'The reviewer has requested additional information. Please contact your Taluk Development Officer.'
    },
  };

  const c = configs[sub.status] || configs.PENDING;
  const reviewDate = sub.reviewedAt ? ` · Reviewed ${formatDate(sub.reviewedAt)}` : '';

  return `
    <div style="background:${c.bg};border:2px solid ${c.border};padding:.85rem 1rem;margin-top:1.25rem;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem;margin-bottom:.4rem;">
        <span style="font-size:.68rem;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:${c.color};">${c.icon} ${c.label}</span>
        <span style="font-family:var(--font-mono);font-size:.72rem;color:var(--text-2);">${sub.code}${reviewDate}</span>
      </div>
      <div style="font-size:.8rem;color:var(--ink);line-height:1.6;">${c.msg}</div>
    </div>`;
}

/* ── Officer status lookup ────────────────────────────────────── */

export function setupStatusLookup() {
  const btn   = document.getElementById('owf-status-lookup-btn');
  const input = document.getElementById('owf-status-lookup-input');
  const out   = document.getElementById('owf-status-lookup-result');
  if (!btn || !input || !out) return;

  btn.addEventListener('click', () => {
    const code = input.value.trim().toUpperCase();
    if (!code) { out.innerHTML = '<span style="color:#E8533A;font-size:.8rem;">⚠ Please enter a submission code.</span>'; return; }
    const sub = getSubmission(code);
    if (!sub) { out.innerHTML = `<span style="color:#E8533A;font-size:.8rem;">⚠ No submission found for code <strong>${code}</strong>. Check the code and try again.</span>`; return; }
    out.innerHTML = renderStatusBadge(code);
  });

  input.addEventListener('keydown', e => { if (e.key === 'Enter') btn.click(); });
}

/* ── Utility ─────────────────────────────────────────────────── */

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
