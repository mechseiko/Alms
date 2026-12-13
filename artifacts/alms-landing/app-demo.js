/* Alms landing page demo: the app window in section two works like the app.
   Copy a number, switch Today / Saved / Done, open a request, save it, mark it
   donated or later. No data leaves the page. */
const root = document.querySelector('[data-app-window]');
const status = document.querySelector('[data-copy-status]');

if (root) {
  const rows = [...root.querySelectorAll('.aw-row')];
  const tabs = [...root.querySelectorAll('.aw-tab')];
  const counts = Object.fromEntries(
    [...root.querySelectorAll('[data-count]')].map((el) => [el.dataset.count, el])
  );
  const empty = root.querySelector('[data-empty]');
  const detail = root.querySelector('[data-detail]');
  const q = (sel) => root.querySelector(sel);
  const notes = new Map();

  let tab = 'today';
  let selected = root.querySelector('.aw-row.is-on') || rows[0] || null;

  const visible = (row) => {
    const saved = row.dataset.saved === 'true';
    if (tab === 'saved') return saved;
    if (tab === 'done') return row.dataset.status === 'donated';
    return row.dataset.status !== 'donated';
  };

  const matchesTab = (row) => {
    if (tab === 'saved') return row.dataset.saved === 'true';
    if (tab === 'done') return row.dataset.status === 'donated';
    return row.dataset.status !== 'donated';
  };

  function setFlag(row) {
    const flag = row.querySelector('.aw-row__flag .badge');
    if (!flag) return;
    const seen = Number(row.dataset.seen || '1');
    let label = '';
    let cls = 'badge';
    if (row.dataset.status === 'donated') {
      label = 'Donated';
      cls += ' badge--done';
    } else if (row.dataset.saved === 'true') {
      label = 'Saved';
      cls += ' badge--gold';
    } else if (row.dataset.status === 'later') {
      label = 'Later';
      cls += ' badge--gold';
    } else if (seen > 1) {
      label = `Seen ${seen}`;
      cls += ' badge--soft';
    }
    flag.className = cls;
    flag.textContent = label;
    flag.parentElement.hidden = !label;
  }

  function fillDetail(row) {
    if (!row) {
      detail.hidden = true;
      return;
    }
    detail.hidden = false;
    const d = row.dataset;
    const seen = Number(d.seen || '1');
    q('[data-d-cause]').textContent = d.cause;
    q('[data-d-bank]').textContent = d.bank;
    q('[data-d-name]').textContent = d.name;
    q('[data-d-amount]').textContent = d.amount;
    q('[data-d-account]').textContent = d.account;
    const seenEl = q('[data-d-seen]');
    seenEl.textContent = `Seen ${seen} times`;
    seenEl.hidden = seen < 2;
    q('[data-d-warning]').hidden = d.warning !== 'true';

    const copy = q('[data-copy]');
    copy.dataset.copy = d.raw || d.account;
    copy.classList.remove('is-copied');
    q('[data-copy-label]').textContent = 'Copy number';

    const saveBtn = q('[data-action="save"]');
    const saveLabel = q('[data-save-label]');
    const saved = d.saved === 'true';
    saveBtn.classList.toggle('is-on', saved);
    saveLabel.textContent = saved ? 'Saved' : 'Save';

    const donatedBtn = q('[data-action="donated"]');
    const donatedLabel = q('[data-donated-label]');
    const donated = d.status === 'donated';
    donatedBtn.classList.toggle('is-on', donated);
    donatedLabel.textContent = donated ? 'Donated' : 'Mark as donated';

    const laterBtn = q('[data-action="later"]');
    const laterLabel = q('[data-later-label]');
    const later = d.status === 'later';
    laterBtn.classList.toggle('is-on', later);
    laterLabel.textContent = 'Later';

    q('#aw-note').value = notes.get(d.id) || '';
  }

  function render() {
    let shown = 0;
    for (const row of rows) {
      setFlag(row);
      row.hidden = !visible(row);
      if (!row.hidden) shown += 1;
      const on = row === selected;
      row.classList.toggle('is-on', on);
      row.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const byTab = {
      today: rows.filter((r) => r.dataset.status !== 'donated').length,
      saved: rows.filter((r) => r.dataset.saved === 'true').length,
      done: rows.filter((r) => r.dataset.status === 'donated').length,
    };
    for (const [key, el] of Object.entries(counts)) el.textContent = byTab[key];
    if (empty) empty.hidden = shown !== 0;

    if (selected && selected.hidden) {
      selected = rows.find((r) => !r.hidden) || null;
      if (root.dataset.view === 'detail' && !selected) root.dataset.view = 'list';
    }
    if (!selected) {
      const first = rows.find((r) => !r.hidden);
      selected = first || null;
    }
    if (detail) fillDetail(selected);
    root.dataset.empty = shown === 0 ? 'true' : 'false';
  }

  function select(row) {
    selected = row;
    if (!row) {
      render();
      return;
    }
    if (window.matchMedia('(max-width: 767px)').matches) root.dataset.view = 'detail';
    render();
  }

  for (const tabBtn of tabs) {
    tabBtn.addEventListener('click', () => {
      tab = tabBtn.dataset.tab;
      for (const t of tabs) {
        const on = t === tabBtn;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      if (!selected || !matchesTab(selected)) {
        selected = rows.find((r) => matchesTab(r)) || null;
      }
      if (window.matchMedia('(max-width: 767px)').matches) root.dataset.view = 'list';
      if (root.dataset.view === 'detail' && !selected) root.dataset.view = 'list';
      render();
    });
  }

  for (const row of rows) {
    row.addEventListener('click', () => select(row));
  }

  const back = root.querySelector('[data-back]');
  if (back) {
    back.addEventListener('click', () => {
      root.dataset.view = 'list';
      if (selected && !selected.hidden) selected.focus();
    });
  }

  root.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn || !selected) return;
    const action = btn.dataset.action;
    if (action === 'save') {
      selected.dataset.saved = selected.dataset.saved === 'true' ? 'false' : 'true';
    } else if (action === 'donated') {
      selected.dataset.status = selected.dataset.status === 'donated' ? 'new' : 'donated';
      if (selected.dataset.status === 'donated') selected.dataset.saved = 'false';
    } else if (action === 'later') {
      selected.dataset.status = selected.dataset.status === 'later' ? 'new' : 'later';
    }
    if (root.dataset.view === 'detail' && !matchesTab(selected)) {
      root.dataset.view = 'list';
    }
    render();
  });

  const note = root.querySelector('#aw-note');
  if (note) {
    note.addEventListener('input', () => {
      if (selected) notes.set(selected.dataset.id, note.value);
    });
  }

  /* copy: the same interaction the app gives, with a short confirmation */
  const timers = new WeakMap();
  function copyText(text, button, labelEl) {
    const done = () => {
      button.classList.add('is-copied');
      if (labelEl) labelEl.textContent = 'Copied';
      if (status) status.textContent = 'Account number copied.';
      const prev = timers.get(button);
      if (prev) clearTimeout(prev);
      timers.set(
        button,
        setTimeout(() => {
          button.classList.remove('is-copied');
          if (labelEl) labelEl.textContent = 'Copy number';
          if (status) status.textContent = '';
        }, 1800)
      );
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, done);
    } else {
      done();
    }
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('.d-copy[data-copy]');
    if (!button) return;
    copyText(button.dataset.copy, button, button.querySelector('[data-copy-label]'));
  });

  render();
}

/* the map's one loop: let a visitor stop it */
const map = document.querySelector('.ng-map');
const mapPause = map && map.querySelector('[data-map-pause]');
if (map && mapPause) {
  mapPause.addEventListener('click', () => {
    const paused = map.classList.toggle('is-paused');
    mapPause.setAttribute('aria-pressed', paused ? 'true' : 'false');
    mapPause.setAttribute('aria-label', paused ? 'Play the map animation' : 'Pause the map animation');
  });
}