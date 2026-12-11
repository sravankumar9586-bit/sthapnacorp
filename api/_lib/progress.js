// Where a request stands for the client: the documents still needed, the named step the work is at,
// the expected date, and the one thing that happens next and who it waits on.
const CL = require('../../assets/checklists.js');

const DOC_STATES = ['received', 'na', 'missing'];

function plan(o) { return CL.forService(o.service_slug, o.category); }

// Each document with its state: received (expert checked it), na (not needed), uploaded (client sent a file), missing.
function checklist(o, files) {
  const marks = o.docs_status || {};
  const sent = {};
  (files || []).forEach((f) => { if (f.doc_key && f.uploaded_by === 'client') sent[f.doc_key] = (sent[f.doc_key] || 0) + 1; });
  const items = plan(o).docs.map((d) => {
    const m = marks[d.k];
    const state = m === 'received' || m === 'na' ? m : (sent[d.k] ? 'uploaded' : 'missing');
    return { k: d.k, label: d.label, hint: d.hint, state, files: sent[d.k] || 0 };
  });
  const needed = items.filter((i) => i.state !== 'na');
  return { items, total: needed.length, done: needed.filter((i) => i.state !== 'missing').length, missing: needed.filter((i) => i.state === 'missing').length };
}

function steps(o) { return plan(o).steps; }

function milestoneLabel(o) {
  const s = steps(o).find((x) => x.k === o.milestone);
  return s ? s.label : null;
}

function isoDate(d) {
  if (!d) return null;
  if (typeof d === 'string') return d.slice(0, 10);
  // DATE columns come back as local-midnight Date objects; keep the calendar day.
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// The single next thing on the request. who: you | expert | sthapnacorp | done
function next(o, list) {
  const eta = isoDate(o.eta);
  switch (o.status) {
    case 'new': case 'unassigned': case 'assigned':
      return { who: 'sthapnacorp', title: 'We are matching you with an expert', text: 'You will get an email as soon as an expert takes your request.' + (list.missing ? ' Meanwhile you can upload the documents below to save time.' : '') };
    case 'accepted':
      return { who: 'expert', title: 'Your expert is preparing your quote', text: 'It will appear on this page and by email.' + (list.missing ? ' You can upload the documents below meanwhile.' : '') };
    case 'quoted':
      return { who: 'you', title: 'Review your quote and pay to start', text: 'Work starts as soon as it is paid. Questions first? Message your expert below.' };
    case 'approved':
      return { who: 'sthapnacorp', title: 'SthapnaCorp will send you a payment link', text: 'Work starts as soon as it is paid.' };
    case 'paid': case 'in_progress':
      if (list.missing) return { who: 'you', title: `Upload ${list.missing} document${list.missing > 1 ? 's' : ''} so your expert can continue`, text: 'The list below shows what is still needed.', eta };
      return { who: 'expert', title: milestoneLabel(o) ? 'Done so far: ' + milestoneLabel(o) : 'Your expert is working on it', text: 'Your expert posts each step here and by email.', eta };
    case 'completed':
      if (o.rating == null) return { who: 'you', title: 'Work completed. Rate your expert', text: 'Your final documents are below.' };
      return { who: 'done', title: 'All done', text: 'Your final documents and payment receipt stay here whenever you need them.' };
    default:
      return null;
  }
}

function cleanDocsStatus(o, key, state) {
  const keys = plan(o).docs.map((d) => d.k);
  if (!keys.includes(key) || !DOC_STATES.includes(state)) return null;
  const cur = Object.assign({}, o.docs_status || {});
  if (state === 'missing') delete cur[key]; else cur[key] = state;
  return cur;
}

module.exports = { plan, checklist, steps, milestoneLabel, next, isoDate, cleanDocsStatus };
