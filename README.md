# NotePin

A vision board, journal and goal planner in one place, made for iPhone.

## Try it on this computer

Double-click **Start NotePin.bat**, or run `node serve.cjs` and open http://localhost:8000. It needs [Node.js](https://nodejs.org), nothing else.

`node serve.cjs --phone` also prints an address for a phone on the same Wi-Fi. That is good for a look around, but offline use and the Paste button need the published version.

`node test.cjs` runs the tests.

## Publish it for her iPhone

The app is set up for Netlify: `netlify.toml` holds the settings and `netlify/functions/pin.mjs` serves `/api/pin`, which lets the short links copied from the Pinterest app bring their picture along.

Send her the address. She opens it in Safari, taps Share, then Add to Home Screen, and opens it from the icon **before** writing anything.

To update the app, publish again. Her pages stay on her phone as long as the address stays the same.

## Where things are kept

Everything she writes stays on her device: text in localStorage, photos in IndexedDB. There is no account and no sync. Losing the phone or deleting the app deletes the pages, so use Settings → Back up now. Backup files are not encrypted.

Browsing Explore and showing saved pins loads pictures from Pinterest.

## How Pinterest works here

Explore reads public boards through the feed behind Pinterest's own website widgets. It needs no key, but Pinterest does not document it for this use, so it could change. Searching opens Pinterest itself, because in-app search needs Pinterest's approval for an API key.

The topics in Explore are listed at the top of `pinterest.js`. Each one is a public board and can be swapped.

## Files

| File | What it holds |
| --- | --- |
| `store.js` | Saving, photos, backups, upgrades from the first version |
| `pinterest.js` | Explore topics, reading pins, understanding links |
| `app.js` | What each screen shows |
| `experience.js` | What happens on a tap |
| `style.css`, `photos.css`, `studio.css` | Basics, pictures, themes and screens |
| `api/pin.js` | Follows short pin.it links |
| `sw.js` | Offline use |
