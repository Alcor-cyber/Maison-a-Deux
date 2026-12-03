// Accès de Claude aux données de Foyer à deux.
// Un point d'accès HTTPS privé : il n'accepte que les requêtes qui portent la clé secrète
// CLAUDE_KEY (en-tête « Authorization: Bearer … »), puis lit ou écrit dans Firestore.
// Seules les données de l'appli sont accessibles : pas les comptes, ni les jetons de notification.
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { getFirestore } = require('firebase-admin/firestore');
const crypto = require('crypto');

const CLAUDE_KEY = defineSecret('CLAUDE_KEY');
const COLS = ['tasks', 'shopping', 'expenses', 'events', 'projects', 'meals', 'recipes', 'ingredients', 'rooms', 'devices', 'recurring'];
const CONFIG_DOCS = ['couple', 'maison', 'seed'];
const MAX_BATCH = 400;

const allowed = (col, id) => COLS.includes(col) || (col === 'config' && (id === undefined || CONFIG_DOCS.includes(id)));
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 200 && !id.includes('/');
const isObj = d => d && typeof d === 'object' && !Array.isArray(d);

function sameKey(got, want){
  if (!want || !got) return false;
  const a = Buffer.from(String(got)), b = Buffer.from(String(want));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// one operation: { op, col, id, data }
function check(o){
  const { op, col, id, data } = o || {};
  if (!['list', 'get', 'set', 'update', 'delete', 'add'].includes(op)) return 'opération inconnue : ' + op;
  if (!allowed(col, id)) return 'collection non autorisée : ' + col;
  if (op !== 'list' && op !== 'add' && !validId(id)) return 'identifiant invalide';
  if (['set', 'update', 'add'].includes(op) && !isObj(data)) return 'données manquantes';
  if (op === 'add' && col === 'config') return 'ajout impossible dans config';
  return '';
}

async function handle(body, db){
  const b = body || {};
  if (b.op === 'cols') return { cols:COLS, config:CONFIG_DOCS };
  // writes of a batch are applied together, or not at all
  if (b.op === 'batch') {
    const ops = Array.isArray(b.ops) ? b.ops : [];
    if (!ops.length || ops.length > MAX_BATCH) return { status:400, error:`entre 1 et ${MAX_BATCH} opérations` };
    for (const o of ops) { const e = check(o); if (e) return { status:400, error:e }; if (['list', 'get'].includes(o.op)) return { status:400, error:'lecture impossible dans un lot' }; }
    const wb = db.batch(); const ids = [];
    ops.forEach(o => { const ref = o.op === 'add' ? db.collection(o.col).doc() : db.collection(o.col).doc(o.id); ids.push(ref.id);
      if (o.op === 'delete') wb.delete(ref); else if (o.op === 'update') wb.update(ref, o.data); else wb.set(ref, o.data); });
    await wb.commit();
    if (isObj(b.notify)) await notify(db, b.notify);
    return { ok:true, ids };
  }
  const e = check(b); if (e) return { status:400, error:e };
  const ref = b.op === 'list' || b.op === 'add' ? null : db.collection(b.col).doc(b.id);
  let out;
  if (b.op === 'list') { const s = await db.collection(b.col).get(); out = { docs:s.docs.map(d => ({ id:d.id, ...d.data() })) }; }
  else if (b.op === 'get') { const d = await ref.get(); out = d.exists ? { doc:{ id:d.id, ...d.data() } } : { status:404, error:'introuvable' }; }
  else if (b.op === 'add') { const r = await db.collection(b.col).add(b.data); out = { ok:true, id:r.id }; }
  else if (b.op === 'set') { await ref.set(b.data); out = { ok:true }; }
  else if (b.op === 'update') { await ref.update(b.data); out = { ok:true }; }
  else { await ref.delete(); out = { ok:true }; }
  if (!out.error && isObj(b.notify)) await notify(db, b.notify);
  return out;
}

// optional: tell both of you on your phones what Claude changed (same path as the app's own notifications)
async function notify(db, n){
  await db.collection('activity').add({ type:String(n.type || 'claude').slice(0, 30), title:String(n.title || 'Claude a mis à jour Foyer à deux').slice(0, 120),
    body:String(n.body || '').slice(0, 300), route:String(n.route || '').slice(0, 40), by:'claude', at:Date.now() });
}

const claudeApi = onRequest({ region:'europe-west1', secrets:[CLAUDE_KEY], maxInstances:2, timeoutSeconds:60 }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error:'POST uniquement' }); return; }
  if (!sameKey(String(req.get('authorization') || '').replace(/^Bearer\s+/i, ''), CLAUDE_KEY.value())) { res.status(401).json({ error:'clé invalide' }); return; }
  try { const out = await handle(req.body, getFirestore()); res.status(out.status || 200).json(out); }
  catch (err) { res.status(500).json({ error:String(err && err.message || err) }); }
});

module.exports = { claudeApi, handle, sameKey };
