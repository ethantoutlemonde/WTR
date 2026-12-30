# WTR — Messagerie chiffrée de bout en bout

Document de cadrage du projet. Sert de référence à l'équipe pendant le dev ; le `README.md` reste le document d'installation/soutenance.

## 1. Pitch

Une messagerie en temps réel où le serveur ne voit jamais le contenu des messages. Chaque salon a sa propre clé de chiffrement (AES-GCM), distribuée uniquement aux membres via leurs clés publiques (ECDH). Le serveur relaie du ciphertext, stocke du ciphertext, et affiche des métadonnées (qui est connecté, combien de messages) — jamais le texte en clair.

Connexion utilisateur : simple login email + mot de passe. Toute la mécanique de clés (génération, stockage, chiffrement/déchiffrement) est invisible : aucune étape crypto exposée à l'utilisateur.

## 2. Rôles

- **USER** : rejoint des salons, discute, envoie des invitations, peut rappeler ses propres messages.
- **ADMIN** : publie le bulletin de sécurité (fil d'actualités), suit le tableau de bord, exclut un user d'un salon.

## 3. Contraintes dures du sujet (rappel)

Non négociables, quel que soit l'avancement des fonctionnalités :

- **TypeScript** en back-end et en front-end, sans exception.
- **Un seul point d'entrée** : `docker compose up --build -d` doit lancer tout le projet, base de données comprise.
- **Aucun polling ni long-polling**, nulle part — y compris comme solution de repli en cas de bug WebSocket/SSE.
- Salons, interactions, modération → **WebSocket** (natif ou socket.io). Fil d'actualités, notifications, tableau de bord → **SSE**. Pas d'inversion, pas de mélange.
- **Fixtures obligatoires** permettant de tester rapidement *toutes* les fonctionnalités attendues (voir §9).
- **README** complet : membres du groupe (prénom, NOM, classe), installation locale avec `.env` expliqué variable par variable + `.env.example`, procédure de chargement des fixtures, identifiants des 2 comptes de test (un par rôle), URL déployée si le bonus est tenté.
- **Note de 0 automatique** si le projet n'est pas sous Docker, ne se lance pas, ou si les comptes de test ne permettent pas de se connecter. Priorité absolue avant toute finition cosmétique.

## 4. Mapping fonctionnalités notées → implémentation

| Fonctionnalité (barème) | Technique imposée | Implémentation WTR |
|---|---|---|
| Salon en direct (2 pts) | WebSocket | Salon chiffré, liste des membres connectés en direct |
| Interaction en direct (2 pts) | WebSocket | **Rappel de message** : l'auteur demande le retrait pour tous ; le serveur refuse si (a) ce n'est pas l'auteur, (b) plus de 2 minutes se sont écoulées, ou (c) le message a déjà été lu par quelqu'un d'autre (motif renvoyé dans chaque cas) ; sinon le message est marqué `recalledAt` et tout le salon le voit disparaître. Un message n'est "lu" que si la fenêtre du lecteur est active (a le focus), autrement tout serait lu instantanément et le rappel ne marcherait jamais |
| Fil d'actualités (1 pt) | SSE | Bulletin de sécurité publié par l'admin, poussé en direct |
| Notifications (2 pts) | SSE | Nouveau message, ajout à un salon, nouvelle connexion détectée — un seul flux SSE global ouvert dès le login, actif sur toutes les pages |
| Publication d'actualités (1 pt) | SSE | Admin publie une entrée du bulletin |
| Tableau de bord (1 pt) | SSE | Nombre de connectés + activité (nb de messages/minute) par salon — métadonnées uniquement |
| Modération (1 pt) | WebSocket | Admin bannit un membre d'un salon (`bannedAt`) : retrait immédiat, ne peut plus écrire ni rejoindre |

Contrainte respectée : aucun polling/long-polling ; socket.io configuré en transport WebSocket uniquement (pas de fallback polling).

**Pour "Choix techniques" (2 pts de la soutenance)** — ce qui circule et pourquoi, à préparer dès maintenant :
- *Salon / interaction / modération → WebSocket* : flux bidirectionnel et persistant nécessaire (le serveur pousse des événements aux clients ET les clients envoient des commandes — message, demande de rappel, action de modération — sur la même connexion).
- *Fil d'actualités / notifications / dashboard → SSE* : flux strictement unidirectionnel serveur → client, pas besoin que le client réponde sur ce canal ; SSE est plus léger qu'un WebSocket et se reconnecte nativement en cas de coupure.
- Ce qui circule concrètement n'est jamais le texte en clair : uniquement du ciphertext + nonce pour les messages, et des métadonnées (compteurs, horodatages, identifiants) pour le fil d'actualités/dashboard/notifications.

## 5. Bonus ciblés (3 pts sur 3)

- **« En train d'écrire »** — éphémère, uniquement via socket.io, pas de persistance.
- **Messages privés** — un salon `DIRECT` à exactement 2 membres (même modèle que les salons de groupe, aucune duplication de code).
- **Images chiffrées** — fichier chiffré côté client (AES-GCM, même clé de salon) puis envoyé en binaire sur le WebSocket, jamais d'upload HTTP séparé.
- **Reprise après coupure** — à la reconnexion (détectée par socket.io, reconnexion automatique), le client **rejoint automatiquement tous ses salons sans action manuelle**, puis récupère le ciphertext des messages envoyés pendant son absence et les déchiffre localement avec la clé de salon déjà en cache.

**Site déployé (1 pt)** : un VPS avec Docker, et Caddy devant pour le HTTPS. Pas de PaaS gratuit, beaucoup coupent les connexions longues (WebSocket et SSE).

Rappel : un bonus non présenté en soutenance n'est pas validé, même s'il est codé — tous les bonus ciblés doivent faire partie du script de démo.

## 6. Création de salon et invitations

- N'importe quel **user** peut créer un salon de groupe.
- On rejoint un salon uniquement sur invitation d'un membre : il saisit le pseudo ou l'email du nouvel arrivant, son navigateur chiffre la clé du salon avec la clé publique de l'invité, puis l'envoie au serveur qui crée la `RoomMembership`.
- L'invitant est forcément en ligne et possède la clé, donc aucune invitation en attente à gérer.

## 7. Sécurité (niveau "renforcé")

En plus du chiffrement E2E, qui est notre thème (le sujet ne le demande pas) :
- Hash des mots de passe en **argon2** (pas bcrypt).
- **Rate limiting** sur les tentatives de login (anti brute-force).
- **Session** : JWT de 8h dans un cookie httpOnly, sans refresh token. Le cookie part tout seul avec fetch, EventSource et WebSocket.

Ces points donnent un angle supplémentaire pour "Choix techniques" en soutenance, sans ajouter de fonctionnalité visible à démontrer.

## 8. Modèle de données (résumé — voir `backend/prisma/schema.prisma`)

- `User` : email, mot de passe (hash), rôle, clé publique ECDH (`publicKey`) et clé privée chiffrée avec une clé dérivée du mot de passe (`encryptedPrivateKey`, `privateKeyNonce`, `privateKeySalt`).
- `Room` — type `GROUP` | `DIRECT`.
- `RoomMembership` : clé de salon chiffrée pour ce membre (`wrappedKey`, `wrappedKeyNonce`), membre qui l'a chiffrée (`wrappedById`), `bannedAt`.
- `Message` — `ciphertext`, `nonce`, `recalledAt`.
- `MessageRead` : une ligne par (message, lecteur), créée seulement quand la fenêtre du lecteur est active, sert à la règle de rappel.
- `News` — bulletin admin, en clair (pas de salon, pas de E2E nécessaire).
- `Notification` — type + payload JSON.

## 9. Fixtures et comptes de test

Deux comptes de démo (un par rôle : admin et alice), plus bob en complément. Leurs clés ECDH sont générées par le script de seed, puis la clé privée est chiffrée avec le mot de passe du compte, comme pour n'importe quel utilisateur. C'est une entorse assumée au modèle zero-knowledge (le seed voit ces clés privées au moment de les créer), strictement limitée aux comptes de test, pour que `docker compose up` affiche immédiatement du contenu lisible plutôt que des salons vides.

Pour couvrir "toutes les fonctionnalités attendues" dès le premier lancement, le seed doit fournir :
- un salon de groupe avec au moins 2 users membres et un historique de messages ;
- une DM (salon `DIRECT`) entre les 2 comptes de test, pour démontrer les messages privés ;
- **un message déjà marqué lu par un autre membre** (`MessageRead`), pour pouvoir tester en direct le refus de rappel "déjà vu par X" ;
- au moins une entrée de `News` déjà publiée, visible immédiatement dans le fil d'actualités ;
- au moins une `Notification` déjà présente, pour vérifier l'affichage sans attendre un événement live.

## 10. Points de vigilance

- Vérifier que SSE et WebSocket survivent au déploiement choisi (certains hébergeurs coupent les connexions longues — explicitement signalé dans le sujet).
- Les messages privés "ouverts dans plusieurs onglets" fonctionnent nativement : les onglets d'un même navigateur partagent le même stockage de clé (IndexedDB/localStorage).
- La démonstration finale doit couvrir *toutes* les fonctionnalités notées avec les comptes de test, sur deux navigateurs ouverts en même temps (exigence explicite du barème de soutenance).
