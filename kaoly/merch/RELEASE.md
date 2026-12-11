# Kaoly · décision de mise en production

**Décision en attente de Gabe.** Le lookbook public est prêt pour la revue. Le domaine principal reste en attente. Contrôles effectués le 11 décembre 2026 sur la tête `f6734f0c` de la [PR #270](https://github.com/Corvus-gent/loading-website/pull/270), comparée à `bbf11375`.

## Routes

| Cible | Résultat observé |
|---|---|
| Lookbook, boutique et fichiers | 200. [Boutique](https://kaoly-merch-lookbook.vercel.app/merch/shop/) · [Fichiers](https://kaoly-merch-lookbook.vercel.app/merch/designs/) |
| Lookbook, ladder et bulletins | 20 variantes, 11 comparaisons, 62 PDF d’une page A4. [Variantes](https://kaoly-merch-lookbook.vercel.app/merch/ladder/) · [Bulletins](https://kaoly-merch-lookbook.vercel.app/merch/ab/) |
| kaoly.corvus.gent/merch/shop et /merch/designs | HTTPS valide, HEAD 404 sur les deux. Les pages de revue sur le domaine Vercel restent utilisables. |
| corvus.gent/kaoly/merch/shop, /preview, invitation de Tom et médias | HEAD 200 sur l’apex. Le www renvoie un 308 vers l’apex, qui conserve le chemin /kaoly. Le domaine final renvoie 404 sur les nouveaux chemins. |
| Middleware candidat | Shop, designs, ladder, A/B, H2 et T2 avec/sans slash réécrits vers des fichiers existants. 18 liens anciens testés sur les trois hôtes font 308 avec la query conservée. |

## CI

La PR est ouverte. Les sept jobs suivants sont rouges. Le test ciblé des routes et les tests Playwright du lookbook couvrent un périmètre différent de la CI générale.

| Job | Cause observée et comparaison avec la base |
|---|---|
| basic | L’import de siteStrings échoue sur le même export dans les deux commits. Antérieur à #270. |
| legacy-browser | Même collision du bouton « filter » et mêmes attentes de texte sur SF dans les deux runs. Ces assertions étaient déjà rouges. |
| e2e | Le test d’entrée dans le realm attend le focus et reçoit « inactive » dans les deux runs. Antérieur. |
| ci-ok | Agrège les résultats de basic et e2e. Même échec en base. |
| flows (desktop-safari) | Accueil au-dessus du seuil de 3 500 ms. 4 400 ms en base, 5 898 ms sur la PR. Le défaut de budget est antérieur. L’écart entre deux mesures ne permet pas d’attribuer sa variation. |
| flows (iphone) | Échec d’installation des dépendances du navigateur, code 100. Le job ne parvient pas aux assertions de l’application. |
| flows (android) | Le solveur C du cube échoue dans flows.spec.js:92. Cette assertion n’était pas rouge sur le run de base. Le diff ne touche ni le solveur ni son test. L’attribution reste ouverte et demande une relance comparable. |

Logs de la PR et de sa base. [CI PR](https://github.com/Corvus-gent/loading-website/actions/runs/48829720526) · [CI base](https://github.com/Corvus-gent/loading-website/actions/runs/48809833530) · [Cube PR](https://github.com/Corvus-gent/loading-website/actions/runs/48829720480) · [Cube base](https://github.com/Corvus-gent/loading-website/actions/runs/48809833582)

## Avant la décision de Gabe

- [x] Vérifier la revue FR/EN, le responsive à 360 et 1280 px, les téléchargements et la console sur le lookbook.
- [x] Vérifier la persistance, la modification d’un vote, l’abstention, le départage de Tom et les étapes précédentes contre un Redis de test isolé.
- [ ] Relancer les jobs iPhone et Android, résoudre l’échec Android ou qualifier sa cause, puis décider du traitement des défauts préexistants.
- [ ] Gabe valide la version à promouvoir sur le projet Vercel de corvus.gent.
- [ ] Après promotion, vérifier le 308 de l’apex et du www vers le sous-domaine, le 200 final, CSP et Cache-Control pour invite et preview, la page d’accueil et les liens courts.
- [ ] Tester la réservation depuis la nouvelle origine avec une donnée de test identifiable et vérifier le résultat côté stock. Le lookbook renvoie à la boutique de réservation existante.

## Choix de conception

Les visuels utilisent quatre vues synthétiques de 627 px agrandies à 1 600 px. Chaque variante réutilise la même vue, les mêmes plis et la même lumière. Les A4 sont des fiches de validation visuelle. Le nombre d’exemplaires physiques, les couleurs d’encre et les dimensions de production restent à valider sur sample. H3 sert à comparer les dos. Le texte sur les tokens reste réservé aux essais et à la pièce événement éventuelle.

Les alternatives de signature sont ouvertes. AB8, AB8b et AB8c comparent respectivement l’ovale, les rayures et le cobalt au même angle pixel. Si plusieurs gagnent contre le pixel, un dernier face-à-face reste à organiser entre elles. Le vote de Tom utilise son lien privé. Les autres votes sont modifiables depuis leur navigateur. Un résultat est un choix de revue susceptible de changer avec les suffrages, sans déclenchement de production.
