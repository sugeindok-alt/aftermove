# Aftermove på Render (gratis)

Render sin gratisplan har ingen varig disk, så kontoar, Pro-kodar og backupar
ligg i ein gratis Postgres-database hos Neon. Alt er gratis, ingen kort trengst.

## 1. GitHub

1. Lag konto på https://github.com og lag eit nytt, tomt repository
   (til dømes `aftermove`, Private går fint). Ikkje huk av for README.
2. I PowerShell i prosjektmappa:

   ```powershell
   & "C:\Program Files\Git\cmd\git.exe" remote add origin https://github.com/<brukarnamn>/aftermove.git
   & "C:\Program Files\Git\cmd\git.exe" push -u origin main
   ```

   Git opnar eit vindauge der du loggar inn på GitHub første gong.

## 2. Neon (databasen)

1. Lag konto på https://neon.tech og lag eit prosjekt (Free).
2. Kopier "Connection string" (startar med `postgresql://`).
3. Lim den inn i ei fil som heiter `database-url.txt` i prosjektmappa
   (fila blir aldri lasta opp til GitHub).

## 3. Render

1. Lag konto på https://render.com (logg inn med GitHub).
2. New -> Blueprint -> vel `aftermove`-repoet. Render les `render.yaml`.
3. Render spør etter to verdiar:
   - `DATABASE_URL`: same connection string som i `database-url.txt`.
   - `SITE_URL`: adressa sida får, t.d. `https://aftermove.onrender.com`
     (kan setjast etterpå under Environment).
4. Vent til bygget er ferdig (5-10 min første gong). Sida er då oppe.

## 4. Flytt kontoane frå PC-en (valfritt)

```powershell
npm run copy-data-to-db
```

Kopierer kontoar, kodar og backupar frå `server-data` til databasen.

## 5. Sel Pro og Lifetime

Folk betaler deg utanfor sida (t.d. Vipps), så sender du dei ein kode:

```powershell
npm run make-code -- life
```

Lifetime (200 kr). `npm run make-code` gir Pro i 30 dagar (49 kr),
`npm run make-code -- list` viser alle kodar. Når `database-url.txt` finst,
virkar kodane på Render-sida med ein gong.

Personen lagar konto (eller loggar inn) på sida, opnar Plans og skriv inn koden.

## Greitt å vite

- Gratisplanen søv etter 15 minutt utan besøk. Første besøk etterpå tek
  omtrent eitt minutt.
- Kvar gong du pushar til GitHub, byggjer Render sida på nytt av seg sjølv.
