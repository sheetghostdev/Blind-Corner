# Blind Corner for iPhone and iPad

This folder is a small native iOS app (Swift, UIKit, WKWebView) that runs the
same game page as the Android app (`web/index.html`), bundled inside the app so
it works offline. Codemagic, a cloud service with Macs, builds it and uploads
it to Apple. You do not need a Mac.

What is where:

- `BlindCorner/` the Swift code, Info.plist, privacy manifest, icon and launch color
- `project.yml` the recipe the build Mac turns into an Xcode project (XcodeGen)
- `scripts/prepare.sh` copies `web/index.html` into the app on every build, downloads PeerJS, makes the Xcode project
- `scripts/make_icon.py` redraws the app icon at 1024x1024 from the web icon design
- `../codemagic.yaml` the two Codemagic builds

The game page is copied fresh from `web/index.html` on every Codemagic build,
and the build checks the finished app holds exactly that file. So to update the
iPhone game: update `web/index.html` (as you do now with `tools/sync.sh`),
push, and start a new iOS build.

## What it costs

- Apple Developer Program: 99 USD per year (Apple's enrollment page; local
  prices can differ). Needed for TestFlight and the App Store.
- Codemagic: free plan, 250 macOS M2 build minutes per month, one build at a
  time, 120 minute limit per build (codemagic.io/pricing, December 2026). The
  builds here stop themselves after 25 and 45 minutes.

## Step 0 (free, optional): prove it compiles

You can do this before paying Apple.

1. Go to codemagic.io and sign up with your GitHub account.
2. On the Applications page click **Add application**, choose **GitHub**,
   click **Next: Authorize integration**, then **Authorize Codemagic CI/CD**.
3. Click **Install GitHub App**, pick your account, choose the
   `Blind-Corner` repository (or all), then **Install & Authorize**.
4. Select `sheetghostdev/Blind-Corner` in the list, pick the project type
   (choose the option for a `codemagic.yaml` / other project if asked), and
   click **Finish: Add application**.
5. Click **Start new build**. In the **Specify build configuration** box pick
   the branch that has `codemagic.yaml` (`ios` until it is merged into
   `main`) and the workflow **iOS simulator check (no signing)**. Start.
6. Green means the app compiled and the game page is inside it. If it is red,
   open the failed step; the first `error:` lines say what went wrong.

## Step 1: join the Apple Developer Program

1. You need an Apple Account (you can make one on the web at
   account.apple.com) with two-factor authentication turned on. Your first and
   last name on it must be your real legal name; a nickname delays approval.
   You also need a street address (no P.O. box) and a phone number.
2. Go to developer.apple.com/programs/enroll and click **Start your
   enrollment**. Enroll as an **Individual**. Pay the 99 USD.
3. Wait for the approval email. Apple's page does not give a time; for
   individuals it is often within a day or two, but it can take longer if they
   need to check your identity. (Not verified from Apple's documentation.)
4. Sign in to appstoreconnect.apple.com and accept the agreement shown in the
   **Business** section (Apple: you can't add an app until the Account Holder
   signs the latest agreement).

## Step 2: register the app ID

1. On developer.apple.com go to **Account**, then **Certificates,
   Identifiers & Profiles**, click **Identifiers** in the sidebar, then the
   **+** button.
2. Pick **App IDs**, **Continue**, type **App** is selected, **Continue**.
3. Description: `Blind Corner`. Choose **Explicit** and enter the bundle ID
   `com.sheetghost.blindcorner` (same as the Android app). Tick no
   capabilities. **Continue**, then **Register**.

## Step 3: create the app in App Store Connect

1. In appstoreconnect.apple.com open **Apps**, click **+** (top left),
   **New App**.
2. Platforms: **iOS**. Name: `Blind Corner` (if Apple says the name is taken,
   use something like `Blind Corner Arena`; the name under the icon stays
   "Blind Corner"). Primary language: English. Bundle ID: pick
   `com.sheetghost.blindcorner`. SKU: anything, for example `blindcorner1`.
   User Access: **Full Access**. Click **Create**.

## Step 4: create the App Store Connect API key (lets Codemagic talk to Apple)

1. In App Store Connect open **Users and Access**, then **Integrations**
   (App Store Connect API is selected), then **Team Keys**. The first time,
   Apple asks the Account Holder (you) to request API access; Apple says
   requests are approved case by case. Wait for that if asked.
2. Click **Generate API Key** (or **+**). Name: `Codemagic`. Access:
   **App Manager** (the role Codemagic's docs recommend). Click **Generate**.
3. You now have three things:
   - the **Issuer ID** (shown above the keys list),
   - the **Key ID** (in the key's row),
   - the key file `AuthKey_XXXXXXXXXX.p8`: click **Download**. Apple lets you
     download it only once. Keep it safe.

Never paste these into a chat, an email or the repository. They go only into
Codemagic in the next step.

## Step 5: add the key to Codemagic

1. In Codemagic open your **Team settings** (for a personal account: your
   account's settings), then **Team integrations**, **Developer Portal**,
   **Manage keys**, **Add key**. (Codemagic's docs use these names; the menu
   can look slightly different for personal accounts.)
2. Name: `codemagic` (exactly this, lower case: `codemagic.yaml` refers to
   it by that name). Enter the Issuer ID and Key ID, choose the `.p8` file,
   **Save**.

## Step 6: make the signing key (once)

Codemagic creates Apple's distribution certificate and the provisioning
profile for you on the build Mac. For that it needs one private key that stays
the same for every build. You make it once on any computer or on your Android
phone, and store it only in Codemagic.

1. On a Windows PC: open **PowerShell**. On Android: install **Termux**
   (from F-Droid or the Play Store) and run `pkg install openssh`.
2. Run:

       ssh-keygen -t rsa -b 2048 -m PEM -f ios_distribution_private_key

   When it asks for a passphrase, press Enter twice (no passphrase).
3. Open the file `ios_distribution_private_key` (not the `.pub` one) in a
   text editor (Notepad, or `cat ios_distribution_private_key` in Termux) and
   copy everything, from `-----BEGIN RSA PRIVATE KEY-----` to
   `-----END RSA PRIVATE KEY-----` inclusive.
4. In Codemagic open the Blind Corner app, **Environment variables** tab.
   Variable name `CERTIFICATE_PRIVATE_KEY`, value: paste the key. Group: type
   `apple_signing` and create the group. Tick **Secret**. Click **Add**.
5. Keep a backup of the key file somewhere private (a password manager is
   ideal), then delete it from the computer or phone. If it is ever lost, make
   a new one the same way; Codemagic will then create a new certificate
   (Apple allows 3 Apple Distribution certificates; revoke old ones in
   Certificates, Identifiers & Profiles if you hit the limit).

No computer at all? See "Plan B signing" at the end.

## Step 7: build and upload

1. In Codemagic click **Start new build**, pick the branch with
   `codemagic.yaml` and the workflow **iOS TestFlight**. Or push a git tag
   that starts with `ios-` (for example `ios-1`), which starts it
   automatically once the repository webhook is set up (app settings,
   **Webhooks**, **Create webhook**).
2. The build: copies the game in, creates or fetches the certificate and
   profile, picks a build number one higher than the newest one in
   TestFlight, builds the `.ipa`, checks the game page inside it, and uploads
   it to App Store Connect.
3. Apple then "processes" the build. This happens after the Codemagic build
   finishes and costs no build minutes; Apple emails you when it is ready
   (usually minutes, sometimes longer).

The version number shown to people comes from `APP_VERSION` in
`codemagic.yaml` (now `1.0.0`). The build number goes up by itself. Raise
`APP_VERSION` (to 1.0.1, 1.1.0, ...) after a version has been released on the
App Store, because Apple won't accept new builds for a released version.

## Step 8: get it on your brothers' iPhones with TestFlight

Your brothers install the free **TestFlight** app from the App Store.

Option A, internal testers (no Apple review, fastest):

1. App Store Connect, **Users and Access**, **+**: add each brother with his
   Apple Account email and a limited role such as **Marketing** or
   **Developer**. They accept the email invite.
2. **Apps**, Blind Corner, **TestFlight** tab, **+** next to **Internal
   Testing**, make a group, tick **Enable automatic distribution**, add your
   brothers. Up to 100 internal testers.
3. They get a TestFlight invite and can install every new build. Internal
   testers can use a build for 90 days.

Option B, external testers (public link, needs a short Apple review):

1. **TestFlight** tab, **+** next to **External Testing**, make a group, add
   the build, fill in the test information (what to test, feedback email,
   contact info).
2. **Submit Review**. Apple reviews the first build; later builds of the same
   version may not need review. Up to 10,000 external testers.
3. In the group, **Create Public Link** and send the link to your brothers.
4. To send each new build there automatically, set
   `submit_to_testflight: true` in `codemagic.yaml` and add
   `beta_groups: [the group name]` under it.

## Step 9 (later): the App Store

What Apple asks for (App Store Connect, your app, the version page and App
Information):

- Screenshots, landscape is fine, PNG or JPEG, no transparency, 1 to 10 each:
  - iPhone with Dynamic Island: 2556 x 1179 or 2622 x 1206 pixels
  - iPad 13-inch (required because the app runs on iPad): 2752 x 2064 or
    2732 x 2048 pixels
  You can take them on an iPhone/iPad running the TestFlight build, or
  capture the web version at those exact sizes in a desktop browser.
- Description, keywords, support URL, and a privacy policy URL (a short page
  in `docs/` on GitHub Pages works).
- App Privacy: do you collect data? **Yes**. Purpose of every line: **App
  Functionality**. Tracking: **No** everywhere.

  | Box to tick | What it is here | Linked to the user |
  |---|---|---|
  | Identifiers: User ID | name in the game, player number, friend code | Yes |
  | Contacts: Contacts | the friends list | Yes |
  | User Content: Gameplay Content | daily score, player card, invites | Yes |
  | User Content: Other User Content | the text of "Report a problem" | No |
  | Diagnostics: Crash Data | error reports | No |
  | Diagnostics: Performance Data | slow play, with phone model and system | No |
  | Identifiers: Device ID | only in a build with notifications | Yes |

  `BlindCorner/PrivacyInfo.xcprivacy` says the same (without Device ID).
- Age rating: answer the questionnaire in App Information. The game has
  cartoon shooting and an in-game chat between players, so expect a teen-ish
  rating.
- Export compliance: already answered in the app (`ITSAppUsesNonExemptEncryption`
  is `NO`; the app only uses Apple's built-in HTTPS), so builds don't wait for
  that question.

Review risks, honestly:

- Guideline 4.2 (minimum functionality) is the usual reason web-wrapper apps
  are rejected: Apple does not want apps that are just a website in a frame.
  This app's case is reasonable: the whole game is inside the app and works
  offline with bots, it has no browser UI, and the native shell adds haptics,
  the share sheet, keep-awake and full-screen landscape. It can still be
  rejected because the same game is free on the web; if so, the reply in App
  Store Connect should explain that it is a complete offline game, not a
  website.
- Guideline 1.2 (user-generated content): the game has player chat. Apple
  expects apps with chat to offer a way to report and block abusive players,
  filter objectionable text, and show contact info. This is likely to come up
  in App Store review (not for TestFlight internal testing).
- The invite text in the game says "open the Android app"; worth rewording
  before App Store release.

## Plan B signing (no computer for Step 6)

Codemagic can make the certificate in its website instead:

1. Codemagic **Team settings**, **codemagic.yaml settings**, **Code signing
   identities**, **iOS certificates**, **Generate certificate**: pick
   **Apple Distribution** and your API key, **Create certificate**. Download
   it right away (only possible once) and keep it private.
2. On developer.apple.com, **Certificates, Identifiers & Profiles**,
   **Profiles**, **+**, choose **App Store Connect** (Distribution), pick the
   App ID `com.sheetghost.blindcorner` and that certificate, name it, and
   generate it.
3. Back in Codemagic, **iOS provisioning profiles**, **Fetch profiles**,
   select it, **Download selected**.
4. In `codemagic.yaml`, in the `ios-testflight` workflow: delete the
   `groups:` / `- apple_signing` lines, add under `environment:`

       ios_signing:
         distribution_type: app_store
         bundle_identifier: com.sheetghost.blindcorner

   and replace the whole "Set up code signing" script with
   `xcode-project use-profiles --project "$XCODE_PROJECT"`.

## How the app works (for whoever maintains it)

- The page is served from `blindcorner://localhost/` by a custom scheme
  handler that reads the bundled `Web` folder. The origin never changes
  between app updates, so localStorage (settings, profile, credits, layouts)
  is kept. WebKit treats a custom-scheme page on host `localhost` as a secure
  context.
- User agent: WebKit's normal one plus ` BlindCornerApp`, like Android, so the
  page knows it is in the app (no "Add to Home Screen" banner, no fullscreen
  request, invite links point to the GitHub Pages site).
- `window.BCNative.share(text)` opens the iOS share sheet (same call as
  Android). `navigator.vibrate` (missing on iOS) is filled in with haptics.
  `window.bcBack` is not used: iPhones have no back button.
- Landscape only on iPhone. On iPad all orientations are declared because
  Apple now expects iPad apps to support resizing; the view controller asks
  for landscape. Status bar hidden, home indicator auto-hidden, screen edges
  defer system swipes during play, screen stays awake, no bounce, no zoom,
  no link previews, links to other sites open in Safari.
- Sound: audio session category Ambient (follows the silent switch, lets
  the player's music keep playing). WebAudio needs no tap to start in the app
  as far as WebKit allows; the page also resumes audio on the first touch.
- PeerJS 1.5.4 is bundled at build time like on Android; if that download
  fails the page loads it from jsDelivr when needed.
- Rating window: the page calls `window.BCApp.review()`, the app calls
  `AppStore.requestReview(in:)` (iOS 16, the oldest version this app runs on).
  Apple decides whether anything shows: at most three times a year, never in
  TestFlight, always in a debug build. No button for it, no question before it.
- If iOS kills the web view the app loads the page again; the page then finds
  its note that a match was running and sends "Ended suddenly" (s18.js).
