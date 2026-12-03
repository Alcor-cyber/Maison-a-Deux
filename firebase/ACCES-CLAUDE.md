# Connecter Claude à Foyer à deux

Une fois branché, vous pouvez demander à Claude, depuis une conversation Claude Code :
« ajoute du lait aux courses », « prépare les menus de la semaine prochaine », « combien a-t-on dépensé en restos ce mois-ci ? »… Il lit et modifie directement vos données, et l'appli se met à jour en direct sur vos deux téléphones.

Comment ça marche : la fonction `claudeApi` de ce dossier est une petite porte d'entrée privée hébergée chez Firebase. Elle n'ouvre qu'avec une **clé secrète** que vous choisissez. Vous enregistrez cette clé à deux endroits : chez Firebase, et dans le coffre-fort de votre environnement Claude (Claude ne la voit jamais, elle est ajoutée automatiquement à ses requêtes).

Claude n'a accès qu'aux données de l'appli (tâches, courses, menus, recettes, ingrédients, budget, agenda, projets, Ma Maison). Pas à vos comptes, ni à vos mots de passe, ni aux jetons de notification.

Il faut le forfait **Blaze** (étape A de NOTIFICATIONS.md). Tout se fait en même temps que l'installation des notifications, depuis le même terminal.

---

## 1. Créer la clé secrète

Dans le terminal ouvert dans le dossier `foyer-notifications`, tapez :
```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Une longue suite de lettres et de chiffres s'affiche : c'est votre clé. **Copiez-la** (gardez le terminal ouvert, vous en aurez besoin à l'étape 3).

## 2. La donner à Firebase et installer la fonction

```
firebase functions:secrets:set CLAUDE_KEY
```
Collez la clé quand il la demande (rien ne s'affiche pendant que vous collez, c'est normal), puis Entrée. S'il propose d'activer **Secret Manager**, répondez **oui** (`y`).

Puis, comme pour les notifications :
```
firebase deploy --only functions
```
À la fin, la console Firebase (menu **Functions**) affiche **notifyPartner** et **claudeApi**.

## 3. La donner à Claude

Dites à Claude dans la conversation : « c'est installé ». Il affichera une **carte sécurisée** : collez-y la même clé et validez. Ne la collez jamais directement dans le message.

C'est tout. La clé reste enregistrée dans votre environnement Claude pour les prochaines conversations.

---

## Couper l'accès

- **Tout de suite** : dans le terminal, `firebase functions:delete claudeApi --region europe-west1`.
- **Changer de clé** : refaites les étapes 1 à 3 avec une nouvelle clé.
