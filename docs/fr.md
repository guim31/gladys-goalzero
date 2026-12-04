# Goal Zero Yeti

Suivez vos stations d'énergie **Goal Zero Yeti** dans Gladys, sur votre Wi-Fi
local : niveau de batterie, énergie restante, puissances d'entrée et de
sortie, temps avant vide ou plein, température, et l'état des ports **USB,
12 V et AC**. Avec l'option « Autoriser le pilotage des ports », Gladys peut
aussi allumer et éteindre les ports, depuis le tableau de bord ou dans des
scènes.

L'intégration parle directement au Yeti sur votre réseau, comme Home
Assistant : ni compte Goal Zero, ni cloud.

> **Développée sans le matériel** : elle s'appuie sur de vraies réponses du
> Yeti publiées par l'intégration Home Assistant `goalzero` et par Nicholas
> Andre. Vos retours sont bienvenus. Intégration indépendante.
> Sans lien avec Goal Zero.

## Aperçu

- Un appareil Gladys par Yeti, identifié par son adresse MAC : changer son
  adresse IP dans la configuration garde l'appareil et son historique.
- Les valeurs sont lues toutes les 30 secondes, et seules celles qui changent
  sont envoyées à Gladys.
- Un widget de tableau de bord montre la batterie, les puissances, le temps
  restant et, si c'est autorisé, un bouton par port.
- Deux déclencheurs de scène (batterie faible, charge terminée) et une action
  de scène (commuter plusieurs ports d'un coup).

## Prérequis

- Gladys **5.1.0** ou plus récent.
- Un Yeti avec Wi-Fi : Yeti Lithium **1400** et **3000** avec le module
  Wi-Fi, série **X** (1500X, 3000X, 6000X). Les Yeti **300, 500 et 700** et
  le Yeti **PRO** utilisent un autre protocole et ne sont pas pris en charge.
- Le Yeti connecté à votre Wi-Fi avec l'appli Goal Zero, sur le même réseau
  que Gladys. Donnez-lui une **adresse IP fixe** dans votre box (bail DHCP
  réservé).

## Configuration

1. Installez l'intégration depuis **Intégrations → Installer depuis GitHub**
   avec l'adresse `https://github.com/guim31/gladys-goalzero`.
2. Dans la configuration, saisissez l'**adresse IP** du Yeti (par exemple
   `192.168.1.50`). Plusieurs Yeti : séparez les adresses par des virgules.
3. Choisissez la **langue des noms** des fonctionnalités (français par
   défaut).
4. Cochez **Autoriser le pilotage des ports** seulement si Gladys doit
   commuter les ports. Attention à ce qui est branché : un frigo ou un
   appareil médical ne doit pas être coupé par une scène.
5. Cliquez sur **Tester la connexion**, puis ajoutez le Yeti depuis l'onglet
   **Découverte**.

## Appareils

| Fonctionnalité            | Type Gladys                   | Remarque                                     |
| ------------------------- | ----------------------------- | -------------------------------------------- |
| Niveau de batterie        | Stockage batterie, %          | plafonné à 100 %                             |
| Énergie restante          | Stockage batterie, Wh         | énergie restant dans la batterie             |
| Puissance d'entrée        | Puissance, W                  | panneaux solaires, chargeur secteur, voiture |
| Puissance de sortie       | Puissance, W                  | tout ce qui est branché                      |
| Temps avant vide ou plein | Durée, minutes                | avant plein en charge, avant vide sinon      |
| Température               | Température de l'appareil, °C |                                              |
| En charge                 | Batterie en charge            |                                              |
| Entrée détectée           | Entrée                        | micrologiciels récents seulement             |
| Ports USB, 12 V, AC       | Interrupteur                  | demande « Autoriser le pilotage des ports »  |

Le temps avant vide ou plein n'a pas de valeur quand rien ne circule (le
Yeti renvoie -1).

## Widget

Le widget **Goal Zero Yeti** montre un Yeti : jauge de batterie, puissances
d'entrée et de sortie, puis l'état (en charge ou sur batterie), le temps
restant, l'énergie restante et la température. Si le pilotage des ports est
autorisé et le Yeti ajouté à Gladys, un bouton par port le commute : un
cercle coché signifie allumé. Deux réglages masquent le détail ou les
boutons des ports.

## Déclencheurs et actions de scène

- **Batterie du Yeti faible** : la batterie est descendue à un seuil (5 à
  50 %). Une fois par décharge : de nouveau seulement après être remontée
  5 points au-dessus. Informations transmises : nom du Yeti, niveau de
  batterie, seuil atteint.
- **Charge du Yeti terminée** : la batterie a atteint 100 %, ou la charge
  s'est arrêtée à 99 % avec l'entrée toujours branchée. Une fois par charge,
  de nouveau après être redescendue sous 95 %. Informations transmises : nom
  du Yeti, niveau de batterie, énergie restante.
- **Commuter les ports du Yeti** (action) : USB, 12 V et AC allumés ou
  éteints en une commande ; un port vide reste tel quel. Demande « Autoriser
  le pilotage des ports ».

Pour d'autres seuils, utilisez le déclencheur « Changement d'état d'un
appareil » de Gladys sur la fonctionnalité _Niveau de batterie_.

## Exemples de scènes

- **Coupure de courant** : « Batterie du Yeti faible » à 20 % → notification
  « Yeti à {{triggerEvent.data.battery_level}} %, coupez ce qui peut
  attendre ».
- **Préserver la batterie** : « Batterie du Yeti faible » à 10 % →
  « Commuter les ports du Yeti », AC éteint.
- **Charge solaire finie** : « Charge du Yeti terminée » → notification, puis
  allumer la prise AC qui alimente le chauffe-eau.
- **La nuit** : à 23 h → « Commuter les ports du Yeti », USB et 12 V éteints.

## Dépannage

- **« Aucun Yeti ne répond »** : vérifiez que le Yeti est allumé, connecté au
  Wi-Fi (voyant Wi-Fi sur son écran) et à cette adresse ; ouvrez
  `http://<adresse>/state` dans un navigateur du même réseau : du JSON doit
  s'afficher. L'intégration réessaie toutes les 30 secondes.
- **L'adresse IP a changé** : saisissez la nouvelle ; l'appareil reste le
  même.
- **Commande de port refusée** : cochez « Autoriser le pilotage des ports »
  dans la configuration.
- **Un port se remet dans l'autre état** : le Yeti le refuse (batterie vide,
  onduleur AC en surcharge) ; la commande échoue et l'état affiché est celui que donne le Yeti.
- Journaux détaillés : variable `LOG_LEVEL=debug` du conteneur.

## Limites

- **Développée sans le matériel** : testée sur de vraies réponses publiées
  par Home Assistant et Nicholas Andre, pas sur un Yeti. Vos retours sont
  bienvenus.
- L'API locale du Yeti n'est pas documentée par Goal Zero : une mise à jour
  du micrologiciel peut la changer. Elle n'a pas de mot de passe : n'importe
  qui sur votre réseau peut lire et commuter les ports, avec ou sans Gladys.
- Une requête à la fois par Yeti, toutes les 30 secondes, comme Home
  Assistant : le petit module Wi-Fi du Yeti n'en supporte pas davantage.
- Pas de découverte automatique sur le réseau : l'adresse se saisit à la
  main.

## Crédits

- Le format des requêtes vient de la bibliothèque
  [`goalzero`](https://github.com/tkdrob/goalzero) de Robert Hillis (MIT) et
  de l'intégration Home Assistant `goalzero` (Apache-2.0), dont les réponses
  de test sont reprises dans les tests.
- Description de l'API par [Nicholas Andre](https://blog.nicholasandre.com/goal-zero-yeti-local-wifi-rest-api/).
- Goal Zero et Yeti sont des marques de leur propriétaire.
  Sans lien avec Goal Zero.
