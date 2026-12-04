// Foyer à deux : notifie le partenaire quand l'autre ajoute une tâche, un rendez-vous,
// une dépense ou un remboursement, un projet, ou termine les courses.
// L'appli écrit un document dans la collection "activity" ; cette fonction l'envoie
// par Firebase Cloud Messaging aux appareils enregistrés dans "pushTokens".
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { recipients } = require('./recipients');
const { logger } = require('firebase-functions');

initializeApp();
const SITE = 'https://alcor-cyber.github.io/Maison-a-Deux/';
const DEAD = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument'];

exports.notifyPartner = onDocumentCreated({ document: 'activity/{id}', region: 'europe-west1' }, async event => {
  const db = getFirestore();
  let a = null;
  try { a = event.data && event.data.data && event.data.data(); } catch (e) { a = null; }
  if (!a) { // installation par gcloud : le contenu de l'évènement n'est pas décodé, on relit le document
    const id = (event.params && event.params.id) || String(event.document || event.subject || '').split('/').pop();
    if (id) { const d = await db.collection('activity').doc(id).get(); a = d.exists ? d.data() : null; }
  }
  if (!a || !a.by) { logger.warn('notif: activité vide ou sans auteur', { doc:String(event.document || event.subject || '') }); return; }
  const [tokSnap, prefSnap] = await Promise.all([db.collection('pushTokens').get(), db.collection('prefs').get()]);
  const tokens = tokSnap.docs.map(d => ({ id: d.id, email: d.data().email }));
  const prefs = Object.fromEntries(prefSnap.docs.map(d => [d.id, d.data()]));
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
  logger.warn(`notif: ${res.successCount} envoyée(s), ${res.failureCount} échec(s)`, { errors:res.responses.filter(r => !r.success).map(r => r.error && (r.error.code + ' ' + r.error.message)) });
  // ménage : un appareil désinstallé ou une autorisation retirée rend son jeton invalide
  await Promise.all(res.responses.map((r, i) => (!r.success && r.error && DEAD.includes(r.error.code))
    ? db.collection('pushTokens').doc(to[i]).delete() : null));
});

// accès de Claude aux données (voir ACCES-CLAUDE.md)
exports.claudeApi = require('./claude-api').claudeApi;
