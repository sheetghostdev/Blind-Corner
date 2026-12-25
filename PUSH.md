# Notifications: "Ann invites you to play Zombies"

What you set up once, in a browser on your Android phone. Until then both apps are built exactly without it. Do part A first; it works without part B.

Before you start: the online service must be running (server/README.md, "Set it up").

**Never paste the text of these files into a chat, an e-mail or the repository.** They go only where it says here. Delete them from Downloads when you are done.

## A. Android (about 15 minutes)

1. Open console.firebase.google.com and sign in with your Google account. Create a new project, name `Blind Corner`. Google Analytics: **off**.
2. On the project's overview page tap the **Android** icon (or **Add app**). Android package name: `com.sheetghost.blindcorner`. Tap **Register app**, then **Download google-services.json**. Skip the remaining steps there.
3. In Firebase open **Settings** (the gear), tab **Service accounts**. Tap **Generate New Private Key**, then **Generate Key**. A second file downloads; its name has `firebase-adminsdk` in it. This one is the real secret.
4. On GitHub, repository Blind-Corner: **Settings > Secrets and variables > Actions > New repository secret**. Open each file in a text app, select all, copy, paste:
   - `GOOGLE_SERVICES_JSON` = the whole text of `google-services.json`
   - `FCM_SERVICE_ACCOUNT` = the whole text of the `firebase-adminsdk` file
5. **Actions > Online service > Run workflow** (the service learns to send). Then **Actions > Build APK > Run workflow** (the app learns to receive). The Play bundle takes the same secret the next time you build it.
6. Try it: update on two phones, be friends, open Friends on the second one and say Yes to the question. Close the game there and invite it from the first.

If a build stops with "GOOGLE_SERVICES_JSON is set, but ...": the wrong or only a part of the file was pasted. Delete the secret to build without notifications.

## B. iPhone (about 30 minutes, when you do not need an iPhone build that hour)

Your testers' installed app keeps working all the time. Your normal workflow **iOS TestFlight** knows nothing of this and stays as it is. Only step 3 touches it: from the moment you save there until the new profile is in Codemagic, no iPhone build may work.

1. Firebase, project overview: **Add app**, **iOS+**. Bundle ID `com.sheetghost.blindcorner`, **Register app**, download **GoogleService-Info.plist**. Skip the rest.
2. The push key. developer.apple.com > Account > **Certificates, Identifiers & Profiles** > **Keys** > **+**. Name `Blind Corner push`, tick **Apple Push Notification service**, **Continue**, **Configure**: an environment that includes production, key type **Team Scoped**. **Confirm**, then **Download** (works only once) and note the **Key ID**.
   In Firebase: **Settings > General**, tab **Cloud Messaging**, the iOS app, **APNs authentication key**, **Upload** for production: the `.p8` file and the Key ID. If it asks for a Team ID: it is on developer.apple.com under Membership details.
3. The permission and the new profile.
   - Same Apple pages, **Identifiers** > `com.sheetghost.blindcorner` > tick **Push Notifications** > **Save** > **Confirm**. Apple now marks the old profile as invalid.
   - **Profiles** > the Blind Corner profile > **Edit** > **Generate** (or **Save**).
   - Codemagic: **Team settings > codemagic.yaml settings > Code signing identities**, tab **iOS provisioning profiles** > **Fetch profiles** > tick the new one, give it a new reference name > **Download selected**. Delete the old one there, so that only one fits.
   - The new profile also signs the normal app.
4. Codemagic, the Blind Corner app, tab **Environment variables**: name `IOS_FIREBASE_PLIST`, value the whole text of `GoogleService-Info.plist`, group `firebase` (create it), tick **Secret**, **Add**.
5. Start the builds by hand, in this order:
   - **iOS simulator check with notifications (no signing)**: proves that it compiles. This one can be done today, before all other steps.
   - **iOS TestFlight**: your normal build, to see that the new profile works.
   - **iOS TestFlight with notifications**: uploads the version with notifications. It checks itself that the permission is really in the app.
6. In App Store Connect, App Privacy: add **Identifiers, Device ID** (App Functionality, linked, no tracking).

Something wrong with the version with notifications? Start **iOS TestFlight** again: the next build is without them.

## For whoever maintains this

- Switches. Android: the environment variable `GOOGLE_SERVICES_JSON` (android/app/build.gradle picks src/push or src/nopush). iPhone: `IOS_PUSH=1` (ios/scripts/prepare.sh uses ios/push.yml on top of project.yml).
- Try a branch without a release: **Actions > Build APK > Run workflow**, choose the branch. It builds once with made-up Firebase values and once for real; the APKs are at the bottom of the run's page. They have the release key and a higher number than the last release: whoever installs one gets the next release only when its number is higher still.
- Firebase is addressed by installation id, not by the old registration tokens (deprecated in 2026). Least versions: Android 25.1.0, iPhone 12.16.0. iPhone SDK 12.19.0 needs Xcode 26.2 or later.
