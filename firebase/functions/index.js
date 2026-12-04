// Foyer à deux : notifie le partenaire quand l'autre ajoute une tâche, un rendez-vous,
// une dépense ou un remboursement, un projet, ou termine les courses.
// L'appli écrit un document dans la collection "activity" ; cette fonction l'envoie
// par Firebase Cloud Messaging aux appareils enregistrés dans "pushTokens".
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { recipients } = require('./recipients');
const { logger } = require('firebase-functions');

initializeApp();
const SITE = 'https://alcor-cyber.github.io/Maison-a-Deux/';
const DEAD = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument'];

// Installée avec gcloud (script go3) : la fonction reçoit le signal « nouveau document dans activity »
// sans se fier à son contenu, puis traite elle-même les activités récentes pas encore envoyées.
// Une transaction marque chaque activité « notified » pour ne jamais l'envoyer deux fois.
async function sendOne(db, a, tokens, prefs){
  const to = recipients(a, tokens, prefs);
  logger.warn(`notif: ${a.type} par ${a.by === 'claude' ? 'claude' : 'un partenaire'} : ${tokens.length} appareil(s) enregistré(s), ${to.length} à prévenir`);
  if (!to.length) return;
  const res = await getMessaging().sendEachForMulticast({
    tokens: to,
    notification: { title: a.title || 'Foyer à deux', body: a.body || '' },
    webpush: {
      notification: { icon: SITE + 'icon-192.png', badge: SITE + 'icon-192.png' },
      fcmOptions: { link: SITE + (a.route ? '#' + a.route : '') },
    },
  });
  logger.warn(`notif: ${res.successCount} envoyée(s), ${res.failureCount} échec(s) ${res.responses.filter(r => !r.success).map(r => r.error && r.error.code).join(' ')}`);
  // ménage : un appareil désinstallé ou une autorisation retirée rend son jeton invalide
  await Promise.all(res.responses.map((r, i) => (!r.success && r.error && DEAD.includes(r.error.code))
    ? db.collection('pushTokens').doc(to[i]).delete() : null));
}

exports.notifyPartner = async () => {
  const db = getFirestore();
  const recent = await db.collection('activity').where('at', '>', Date.now() - 10 * 60 * 1000).get();
  const todo = [];
  for (const d of recent.docs) {
    if (d.data().notified) continue;
    const claimed = await db.runTransaction(async t => {
      const cur = await t.get(d.ref);
      if (!cur.exists || cur.data().notified) return null;
      t.update(d.ref, { notified: true });
      return cur.data();
    });
    if (claimed && claimed.by) todo.push(claimed);
  }
  if (!todo.length) return;
  const [tokSnap, prefSnap] = await Promise.all([db.collection('pushTokens').get(), db.collection('prefs').get()]);
  const tokens = tokSnap.docs.map(d => ({ id: d.id, email: d.data().email }));
  const prefs = Object.fromEntries(prefSnap.docs.map(d => [d.id, d.data()]));
  for (const a of todo) await sendOne(db, a, tokens, prefs);
};

// accès de Claude aux données (voir ACCES-CLAUDE.md)
exports.claudeApi = require('./claude-api').claudeApi;
