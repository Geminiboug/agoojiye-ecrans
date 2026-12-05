# AGJ Écrans — application des écrans de bord AGOOJIYÉ Mobility

Une seule application Android pour tous les écrans du véhicule. Au premier lancement on choisit la fonction de l'écran
(Conducteur, Passager, Rang 2, Fond), la ligne, la source des données (réelle ou simulée), la langue, le thème, etc.
Le choix est mémorisé. On rouvre les réglages par un **appui long de 1,2 s dans le coin en haut à gauche**.

## 1. Construire l'APK

```powershell
.\build.ps1 -UpdateUrl "https://exemple.com/maj/manifest.json" -Vehicle "AGJ-014"
```
- Résultat : `build\agj-ecrans.apk`. Sans paramètre : version 1.0.0, code 1, pas d'adresse de mise à jour.
- Nouvelle version de l'application : `.\build.ps1 -Name 1.1.0 -Code 2 -UpdateUrl ...` (le code doit toujours augmenter).
- Au premier build, deux jeux de clés sont créés dans `keys\` :
  - `agj-release.jks` signe l'APK. **Toutes les versions doivent être signées avec la même clé**, sinon la tablette refuse la mise à jour.
  - `fleet.key` / `fleet.pub` signent les paquets de mise à jour. La clé publique est incluse dans l'APK.
  - **Sauvegardez le dossier `keys\` (hors d'internet public).** Perdre ces clés = devoir réinstaller toutes les tablettes à la main.

Outils utilisés : SDK Android déjà installé sur le PC (build-tools 36, android-37) et le JDK. Pas besoin de Gradle ni d'Android Studio.

## 2. Installer sur une tablette

```
adb install -r build\agj-ecrans.apk
```
ou copier l'APK sur la tablette et l'ouvrir. Accepter la localisation (GPS) et le Bluetooth quand demandé.
Sur une tablette avec les services Google, Play Protect peut demander un scan à la première installation.

### Mode kiosque et mises à jour silencieuses (recommandé pour le terrain)
Sur une tablette **neuve ou remise à zéro, sans compte Google** :
```
adb shell dpm set-device-owner com.agoojiye.ecrans/.AdminReceiver
```
L'application devient « propriétaire de l'appareil » : écran verrouillé sur l'application (mode kiosque), installation
des nouvelles versions sans aucune confirmation. Pour sortir du kiosque : réglages > Données > Avancé > « Quitter le mode kiosque ».
Sans ce mode, Android demande une confirmation sur l'écran à chaque nouvelle version de l'APK.

## 3. Données réelles ou simulation
- **Simulation** : trajet de démonstration identique sur tous les écrans (même horloge). Sert aux essais et aux démos.
- **Réel** : vitesse et position par le GPS de la tablette ; prochain arrêt, distance et heure d'arrivée calculés avec les
  arrêts de la ligne (`ui\content.js`, **coordonnées d'exemple à remplacer par les vraies**).
- **Boîtier OBD-II Bluetooth (ELM327)** : appairer le boîtier dans les réglages Bluetooth de la tablette, puis le choisir dans
  Réglages > Données > Avancé. Il fournit la vitesse du véhicule et le niveau de batterie. La commande du niveau de batterie
  dépend du constructeur : réglable à distance avec `obdSocCmd` (défaut `015B`) et `obdSocScale` (défaut `0.392`).
  Sans niveau reçu, la batterie affiche « — » (jamais une valeur inventée).

## 4. Écrans liés (demande d'arrêt)
Les écrans d'un même véhicule s'échangent des messages (ex. « arrêt demandé ») en réseau local WiFi (UDP, port 47474),
par exemple via le point d'accès WiFi de la tablette du conducteur. Chaque message est signé avec le numéro de véhicule
et la « clé de flotte » (Réglages > Données > Avancé) : les écrans d'un autre véhicule sont ignorés.
Tous les écrans d'un véhicule doivent avoir le même numéro de véhicule et la même clé.

## 5. Mises à jour (par le créateur)
Le créateur publie un dossier de fichiers sur n'importe quel hébergement web ; les tablettes le vérifient au démarrage,
puis toutes les 15 minutes. Tout est **signé** : une tablette refuse un paquet non signé par votre clé, plus ancien que le
dernier reçu, ou dont l'empreinte (SHA-256) ne correspond pas.

Ce qu'on peut envoyer :
| Type | Contenu | Quand c'est appliqué |
|---|---|---|
| Écrans et contenu | tout le dossier `ui\` : écrans, styles, textes, arrêts, actus, quiz, polices, vidéos, musique | à l'arrêt (véhicule immobile 10 s) ; retour automatique à l'ancien écran si le nouveau ne démarre pas |
| Réglages | n'importe quel réglage, imposé (verrouillé) ou en valeur par défaut | immédiatement |
| Application | nouvel APK | à l'arrêt (30 s immobile) ; silencieux en mode propriétaire |

Publier :
```powershell
java tools\Fleet.java pack ui=ui uiversion=1.0.1 out=dist
java tools\Fleet.java pack ui=ui uiversion=1.0.1 apk=build\agj-ecrans.apk apkcode=2 apkname=1.1.0 out=dist
java tools\Fleet.java pack config=reglages.json locked=son,fleetKey out=dist
```
Puis envoyer tout le contenu de `dist\` à l'adresse donnée avec `-UpdateUrl` (manifest.json, manifest.sig, ui-X.zip, agj-N.apk).
Essai local : `jwebserver -d dist -p 8088`, puis adresse `http://10.0.2.2:8088/manifest.json` dans l'émulateur.
Un paquet « écrans » d'une version supérieure à celle de l'APK installé peut exiger une version minimale : `min_apk=2`.

## 6. Ce qui a été vérifié, et ce qui reste à essayer sur le terrain
Vérifié sur l'émulateur Android 17 : démarrage, interface, simulation, réception d'un paquet signé, téléchargement et application
d'un nouvel écran (avec réglages imposés), téléchargement et installation d'une nouvelle version de l'APK avec relance automatique.
**Pas encore essayé sur du matériel réel** : GPS en roulant, boîtier OBD Bluetooth, messages entre plusieurs tablettes,
mode propriétaire de l'appareil et installation silencieuse, démarrage automatique au branchement. Les arrêts de `content.js`
sont des coordonnées d'exemple ; la radio, les clips, Awalé/Mots/Serpent et la langue fon restent à fournir.

## Mesures du moteur (écran conducteur)
En simulation, tension, courant, températures, régime, conso, puissance et voyants sont simulés. En réel, chaque mesure absente affiche « — ». Le régime moteur standard (OBD 010C) est lu par défaut. Les autres se déclarent à distance dans la config (clé obdPids), par exemple :

    [{"k":"volt","cmd":"220101","n":2,"p":3,"s":0.1,"o":0}, {"k":"f_belt","cmd":"220110","n":1}]

Clés : volt, amp, mt, rpm, cons, bt, gear (0=P 1=R 2=N 3=D), kw, f_eco, f_ebd, f_brake, f_belt, f_door, f_light. Les requêtes propres au constructeur (mode 22) sont à relever sur le véhicule.
