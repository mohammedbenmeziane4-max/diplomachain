# Vidéo de démonstration (5 minutes maximum)

## Avant d'enregistrer

1. Lancer `demo\start-demo.cmd` (double-clic).
2. MetaMask : ajouter le réseau `http://127.0.0.1:8545`, identifiant de chaîne `31337`.
3. Importer les comptes #0 (université et administrateur) et #1 (étudiant) affichés dans
   la fenêtre « DiplomaChain-blockchain ». Les renommer « Université » et « Étudiant ».
   Ce sont des clés de test publiques : ne jamais y envoyer de vrais fonds.
4. Si la chaîne a été redémarrée : dans MetaMask, effacer les données d'activité des deux comptes.
5. Copier l'adresse du compte « Étudiant ».
6. Ouvrir http://localhost:5173. Fermer les autres onglets et couper les notifications.
7. Faire un essai complet sans enregistrer, puis relancer la démo pour repartir de zéro.

## Enregistrer

OBS Studio, source « Capture d'écran » (tout l'écran) : les fenêtres de MetaMask sont ainsi
visibles. La barre de jeu Windows (Win+Alt+R) n'enregistre qu'une fenêtre et les manquerait.
Vérifier le son du micro sur un essai de 10 secondes.

## Scénario

Après chaque changement de compte, la page se recharge : recliquer sur « Connecter MetaMask ».

| Temps | À l'écran | À dire |
|---|---|---|
| 0:00 | Accueil | « DiplomaChain permet d'émettre et de vérifier des diplômes avec la blockchain. La vérification se fait en quelques secondes, sans contacter l'école. » |
| 0:25 | Compte Université, connexion, Espace université | « Seules les adresses autorisées par le contrat peuvent émettre. » |
| 0:40 | Adresse de l'étudiant, `diplome-original.pdf`, nom « Sara Exemple », intitulé « Diplôme d'Ingénieur », année 2026, mention Bien. Émettre | « Le PDF reste dans le navigateur. Seule son empreinte SHA-256 va sur la blockchain. Les informations personnelles vont sur un serveur, où elles restent effaçables. » |
| 1:15 | Signer puis confirmer dans MetaMask, montrer l'identifiant 1 | « La première demande est une signature pour le serveur, la seconde la transaction. » |
| 1:40 | Compte Étudiant, connexion, Espace étudiant, charger les diplômes, montrer le QR | « L'étudiant retrouve ses diplômes et partage un QR code ou un lien. » |
| 2:15 | Vérification, identifiant 1, `diplome-original.pdf` | « Un employeur vérifie sans compte : le diplôme est authentique. » |
| 2:45 | Même identifiant, `diplome-falsifie.pdf` (montrer d'abord la mention modifiée) | « J'ai seulement changé la mention. L'empreinte ne correspond plus : invalide. » |
| 3:20 | Compte Université, connexion, Espace université, révoquer 1, motif « Erreur de saisie », confirmer | « La révocation exige un motif et reste tracée. » |
| 3:55 | Vérification, identifiant 1, `diplome-original.pdf` | « Le même document est maintenant signalé comme révoqué. » |
| 4:20 | Historique, charger | « L'historique est reconstitué à partir des événements du contrat. » |
| 4:40 | Accueil | « Merci. » |

Si la vidéo dépasse 5 minutes, couper les attentes au montage.
