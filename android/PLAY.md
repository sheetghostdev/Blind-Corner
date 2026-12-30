# Putting Blind Corner on Google Play (Android phone only, no computer)

Checked against Google's and Termux's own pages on 21 Dec 2026. Google changes these rules often, so if a screen in Play Console disagrees with this file, trust the screen.

## What is already done in the repo

- Branch `play` raises the app to API 36 (Google requires new apps and updates to target Android 16 / API 36 from 31 Aug 2026) and handles the new Back and full-screen rules.
- `.github/workflows/play.yml` builds a signed `.aab` (the file format Play wants) on demand. It does not publish anything.
- Your direct-download app (GitHub release, Obtainium) is built by `build.yml`, signed with the old public key. That is unchanged.
- Store art is in `android/store/`: `icon-512.png`, `feature-graphic-1024x500.png`, five phone screenshots (1080x1920).
- `docs/privacy.html` is the privacy policy page.

IMPORTANT: GitHub only shows a "Run workflow" button for a workflow file that exists on the default branch (`main`). So the `play` branch must be merged into `main` first. Merging also starts the normal `build.yml` run and publishes a new APK release for Obtainium. That is fine. It also puts the privacy page live at https://sheetghostdev.github.io/Blind-Corner/privacy.html (GitHub Pages serves `docs/` from `main`, wait a few minutes after the merge).

## Two things to know before you start

1. The Play version and your Obtainium version have the same app id (`com.sheetghost.blindcorner`) but different signing keys. Android will not install one over the other. To switch your own phone from the Obtainium version to the Play version you must uninstall first, which deletes the game's saved data on that phone (names, credits, cosmetics, maps). Same going back. Plan to keep playing the Obtainium version until you are done testing, or test on another phone.
2. The same id is why iPhone and Android stay matching. Do not change it.

## Which signing path is simplest

Simplest: let Google keep the real app signing key (Play App Signing, the default for new apps) and you only make a small "upload key" yourself. The upload key only proves to Google that a bundle came from you. Google re-signs the app with its own key before people install it. If you ever lose the upload key, you are not locked out: you make a new one and ask Play support to reset it (Play Console, Test and release, App integrity, "Request upload key reset", you upload a new certificate in .pem form).

The harder path is to bring your own app signing key into Play. Do not do that: if you manage it yourself and lose it, it cannot be reset.

You cannot skip the upload key entirely, because GitHub has to sign the bundle.

## A. Make the upload key on your phone and save it in GitHub

1. Install Termux from F-Droid or from the Termux GitHub releases page. Do not use the Google Play version (the Termux project calls it experimental). If you add Termux:API later, install it from the same place.
2. Open Termux and run:

       pkg update
       pkg install openjdk-17

   (If it says the package is not found, run `pkg search openjdk` and install one of the listed openjdk packages, 17 or 21, either works.)
3. Make the key. Pick one strong password and use it for both password questions. Write it in your password manager now.

       keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000

   Answer the name questions with anything (your name is fine). Type `yes` at the end. The alias is `upload` unless you changed it.
4. Make the text copy of the key that GitHub needs:

       base64 -w0 upload.jks > upload.b64

5. Back it up BEFORE anything else:

       termux-setup-storage
       cp upload.jks upload.b64 ~/storage/downloads/

   Allow the storage permission. Then from the Files app move both files somewhere safe that is not this phone only (your password manager's file attachments, or Google Drive, or email to yourself). Store the password with them. Never paste the key, base64 text or password into a chat, into the repo, or into an issue.
6. Put four values into GitHub (use the GitHub website in your phone browser, menu, "Desktop site" if the page looks cut down): repository `sheetghostdev/Blind-Corner`, Settings, Secrets and variables, Actions, New repository secret. Create these, names exactly:
   - `PLAY_KEYSTORE_BASE64`: the whole contents of `upload.b64`. To copy it: `pkg install termux-api` (needs the Termux:API app) then `termux-clipboard-set < upload.b64`, and paste. Or open `upload.b64` from your Downloads folder in a text editor, select all, copy.
   - `PLAY_KEYSTORE_PASSWORD`: your password.
   - `PLAY_KEY_ALIAS`: `upload`
   - `PLAY_KEY_PASSWORD`: the same password.
7. Merge the `play` branch to `main` (GitHub website: open a pull request from `play` to `main`, then Merge).
8. Actions tab, "Build Play bundle", Run workflow. If a secret is missing the run stops at the first step and tells you which one. When it finishes (about 5 minutes), open the run, scroll to Artifacts, tap `BlindCorner-play-aab` to download a zip. Unzip it with the Files app. Inside is the `.aab`. The version number goes up on every run, so you can always build again.

## B. Play Console account and the app

1. Create the developer account at play.google.com/console. Personal account, one-time fee (Google's page does not state the amount; it was 25 USD at last check, so confirm on screen). You need a government ID and a Google Payments profile whose details match it. Google says you must finish identity verification before you can submit apps. New personal accounts must also prove they have a real Android device by using the Play Console app on the phone: install "Google Play Console" from Play, sign in, and follow the verification prompt.
2. Create app: name Blind Corner, language English, App, Free. Accept the declarations.
3. Dashboard "Set up your app" asks for the forms below. Truthful answers for this game:
   - Privacy policy URL: https://sheetghostdev.github.io/Blind-Corner/privacy.html
   - App access: all functionality available without login.
   - Ads: no ads.
   - Content rating: category "Game". Answer the questions honestly for a cartoon top-down shooter. Shooting enemies and zombies with guns is violence in a cartoon/fantasy style, there is no gore you should claim that is not in the game (check by looking at the game before you answer), no sexual content, no gambling, no drugs, no in-app purchases for real money. Users can interact: yes, players can send quick chat and typed text to each other, and share names. No location sharing. Expect a teen-ish rating with a "Users interact" notice; accept whatever the questionnaire computes.
   - Target audience: 13 and up (select 13-15, 16-17, 18+). Reason: it has shooting and open chat between strangers, and if you include under 13 Google applies the Families policy (extra rules). Do not make the store text or art childish, because Google also asks whether the app appeals to children.
   - Data safety. Collects or shares data: **Yes**. Encrypted in transit: **Yes**. Users can ask for deletion: **Yes**, link `https://sheetghostdev.github.io/Blind-Corner/privacy.html#delete`. For every line below: Collected **yes**, Shared **no**, processed ephemerally **no**, and **users can choose** (everything can be turned off in the game).

     | Box to tick | What it is here | Purpose |
     |---|---|---|
     | Personal info: Name | the name in the game, seen by others in a room and on the leaderboard | App functionality |
     | Personal info: User IDs | player number, friend code | App functionality |
     | Contacts: Contacts | the friends list | App functionality |
     | Messages: Other in-app messages | chat in a room, phone to phone | App functionality |
     | App activity: Other actions | daily score, in menu, room or match, invites | App functionality |
     | App activity: Other user-generated content | the player card, and the text of "Report a problem" | App functionality |
     | App info and performance: Crash logs | error reports | Analytics (Google counts "diagnose and fix bugs" there) |
     | App info and performance: Diagnostics | slow play, phone model, system version, memory | Analytics |
     | Device or other IDs | only if the build has notifications (Firebase id) | App functionality |

     Nothing else: no location (the internet address is not used for a place), no advertising. If a screen words something differently, trust the screen and tick more rather than less.
   - Advertising ID: No (the app does not use it).
   - Other declarations (government, financial, health, news): No / not applicable.
   - Category: Games > Action. Contact email (required, shown publicly), your choice.
4. Store listing: upload `icon-512.png`, `feature-graphic-1024x500.png`, and the screenshots from `android/store/`. Current rules: icon 512x512 PNG, max 1 MB; feature graphic 1024x500 JPEG or 24-bit PNG with no transparency; phone screenshots 2 to 8, each side 320 to 3840 px, long side at most 2.3 times the short side, 16:9 or 9:16 are fine. The five provided are 1080x1920. Short description (80 characters): "Top-down shooter: you only see what is in your cone. Solo or online with friends." Full description: adapt the first paragraphs of README.md.
5. Release: Test and release, Internal testing, Create new release. On the first upload Play enrolls the app in Play App Signing (accept). Upload the `.aab`. Save and roll out to internal testing.

## C. The 12-tester rule (applies to your account because it is a personal account made after 13 Nov 2023)

Google's rule: before you can ask for production access you must run a closed test with at least 12 testers who stay opted in for 14 days in a row. If someone leaves and rejoins, the 14 days must be unbroken for them to count.

Plan:
1. Internal testing first (up to 100 testers, no wait for review): add your own Google account, install the app from the link on your phone, check it starts, rotates, back button works, online play works. (Uninstall the Obtainium copy first, see above.)
2. Closed testing: Test and release, Testing, Closed testing, create track, Testers, create an email list and add at least 15 Google (Gmail) addresses so you have a margin for people who drop out. Testers need an Android phone: iPhones will not work, so recruit family and friends who use Android. Release your bundle to the track, then send everyone the opt-in link from the track page.
3. What each tester does: open the link on their Android phone logged in with the listed Google account, tap "Become a tester", then "Download it on Google Play", install, open the game now and then, and DO NOT leave the test for 14 days.
4. How you check: the app dashboard in Play Console shows the closed-test requirement and how many testers are currently opted in (this exact screen I could not view; Google's page only says to use the Dashboard). Wait until it shows 12 or more for 14 days, collect any feedback.
5. Apply: Dashboard, "Apply for production", fill the three parts (about your closed test, about your app, about your production readiness). Google says review usually takes up to 7 days but can be longer. Then create a Production release with the same or a newer bundle.

## D. Later builds

Run the workflow again for each update. Each run raises the version number automatically (10 times the run number, plus one extra per re-run), so it always beats the previous upload. Upload each new `.aab` to a Play release. Leave `build.yml` and Obtainium alone.

## The rating window

The Play build asks Google now and then to show its own rating window, 1.5 seconds after a won match or something else good (not before the third day or fourth session, 45 minutes of play, and at most every 120 days). Google decides whether it shows and never tells the game. There is no button for it and nothing to set up. Google's rules forbid asking "Do you like the game?" first, and any reward: do not add either. To see it on your phone the app must be installed from Play (internal testing is enough), and your Google account must not have rated it yet.

## E. Android developer verification (heads up)

Google is starting to require developers to register app ids for apps on certified Android phones. Apps from Play with Play App Signing are claimed automatically. For apps outside Play, Google's FAQ says there is no deadline yet outside certain regions, global rollout is in 2027. Your Obtainium APK uses the same app id with a different key, so you may need to deal with that in Play Console's verification page later. Check it after the app is created. Nothing here has been tested on a real phone.
