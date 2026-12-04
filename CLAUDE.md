# Foyer à deux : notes pour Claude

App de couple (tâches, courses, menus, recettes, budget, agenda, projets, Ma Maison).
Partenaires : `a` = Thomas (bleu, chat gris), `b` = Christelle (ambre, chat roux), `both` = les deux.
Site : https://alcor-cyber.github.io/Maison-a-Deux/ · données dans Firestore (projet `foyer-a-deux`).

## Agir directement sur les données de l'app

Quand l'utilisateur demande d'ajouter, cocher, modifier ou consulter quelque chose dans l'app
(« ajoute du lait aux courses », « prépare les menus », « combien en restos ce mois-ci »), utiliser l'API :

```
POST https://europe-west1-foyer-a-deux.cloudfunctions.net/claudeApi
Content-Type: application/json
```

La clé (`Authorization: Bearer …`) est ajoutée automatiquement par le proxy réseau de l'environnement :
ne jamais l'écrire, ni la demander dans le chat. Si la requête répond 401 ou si l'hôte est bloqué,
appeler `request_credential` pour l'hôte `europe-west1-foyer-a-deux.cloudfunctions.net` (type bearer).

Opérations (corps JSON) :
- `{"op":"cols"}` : collections autorisées
- `{"op":"list","col":"tasks"}` → `{docs:[{id,…}]}`
- `{"op":"get","col":"…","id":"…"}` · `{"op":"add","col":"…","data":{…}}` → `{id}`
- `{"op":"set"|"update","col":"…","id":"…","data":{…}}` · `{"op":"delete","col":"…","id":"…"}`
- `{"op":"batch","ops":[{op,col,id,data},…]}` (écritures seulement, 400 max, tout ou rien)
- Ajouter `"notify":{"type":"claude","title":"…","body":"…","route":"courses"}` à une écriture
  pour prévenir les deux téléphones (ne fonctionne pas avec `cols`). À utiliser pour les changements visibles.

Collections : tasks, shopping, expenses, events, projects, meals, recipes, ingredients, rooms, devices, recurring,
plus `config` (docs couple, maison, seed). Toujours lire un exemple (`list`) avant d'écrire, pour garder le même format.
Mettre `createdAt: Date.now()` (ms) sur les nouveaux documents. Dates au format `AAAA-MM-JJ`.

Formats observés :
- tasks : `{title, who:'a'|'b'|'both', due, rec:'none', done:false, createdAt}`
- shopping : `{name, cat, qty, ingId?, done:false, createdAt}` (id `ing-<ingId>` quand lié à un ingrédient)
- expenses : `{label, amount, cat, date, payer:'a'|'b', split:'both', createdAt}`
- events : `{title, date, time:'HH:MM', who, place, createdAt}`
- projects : `{title, desc, deadline, budget, status, steps:[{id,text,done}], createdAt}`
- meals : id `AAAA-MM-JJ_midi|soir` : `{date, slot, recipeId, title, cook, createdAt}`
- recipes : `{name, items:[{ingId,name,qty,unit}], steps, tags, price, link}`
- ingredients : `{name, cat, unit, nutri?}`

## Code de l'app

Source : `/home/user/foyer/index.html` dans les sessions où il existe, sinon `index.html` (version construite).
Fonctions Firebase : `firebase/functions/` (installées depuis Cloud Shell avec `go2` pour claudeApi, `go3` pour notifyPartner, `diag` pour le diagnostic).
Mettre à jour `APP_NOTES` (sur une ligne) à chaque nouvelle version. Ne jamais écrire les e-mails des utilisateurs dans les fichiers publics.

## À faire

- Transformer l'accès claudeApi en **connecteur Claude** (serveur MCP distant avec connexion OAuth) pour piloter l'app
  depuis n'importe quelle discussion claude.ai, sans exposer la clé. Prévu un week-end, depuis un ordinateur.
