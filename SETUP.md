# Setting up Illam

Illam needs a Firebase project before anyone can sign in. You do this once, in about 20 minutes.

## 1. Create the Firebase project

1. Open <https://console.firebase.google.com> and choose **Create a project**. Name it `illam`.
2. **Authentication**: choose **Get started**, then **Sign-in method**, then **Google**, and turn it on.
3. **Firestore Database**: choose **Create database**, production mode, location `asia-south1` (Mumbai). The location cannot be changed later.
4. **Storage**: choose **Get started**, with the same location. Firebase asks you to move to the **Blaze** plan here, which needs a payment card. Usage beyond the free allowance is billed, so set a budget alert when it offers one.

## 2. Register the Android app

1. In **Project settings**, under **Your apps**, add an **Android** app with the package name `com.prashanth.spmansion`.
2. Add your SHA-1 fingerprint. Google sign-in fails with `DEVELOPER_ERROR` without it.

   For builds made on this computer, run this in the `sp-mansion` folder and copy the `SHA1` line:

   ```powershell
   & "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore android\app\debug.keystore -alias androiddebugkey -storepass android
   ```

   For builds made with EAS, run `npx eas-cli@latest credentials -p android` and add that SHA-1 as well. After publishing on Google Play, also add the one from Play Console, under **App signing**.

You can skip downloading `google-services.json`. The app does not use it.

## 3. Fill in `.env`

1. In **Project settings**, under **Your apps**, add a **Web** app. Firebase shows a `firebaseConfig` block.
2. Copy `.env.example` to `.env` and paste the matching values.
3. For `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, open **Authentication**, **Sign-in method**, **Google**, **Web SDK configuration**, and copy the **Web client ID**. Use this one, not the Android client ID.

## 4. Publish the security rules

The rules keep tenant details and ID proofs private. Do this before adding real people.

```powershell
npx firebase-tools@latest login
```

```powershell
npx firebase-tools@latest deploy --only firestore:rules,storage --project YOUR_PROJECT_ID
```

If it asks to let Storage rules read Firestore, answer yes. That is how Storage knows who is staff.

## 5. Make yourself the owner

Anyone who signs in joins as staff, who see only rooms, names and phone numbers. The first owner is set by hand.

1. In **Firestore Database**, choose **Start collection** and name it `members`.
2. Set the **Document ID** to your Gmail address, in lowercase.
3. Add one field: `role`, type string, value `owner`.

Everyone else gets their role in the app, under **Settings**, **People with access**.

| Role | Can do |
| --- | --- |
| Staff | See rooms, names, phones and emergency contacts |
| Manager | Also rent, payments, electricity, ID proofs, and adding people and rooms |
| Co-owner | Also settings, deleting, and changing roles, except an owner's |
| Owner | Everything |

Removing someone sets their role to `blocked`. Do not delete their entry in `members`, or they can join again as staff.

Staff read copies kept in `contacts`, `places` and `settings/public`. The phones of owners and managers update these whenever the app is open.

## 6. Run it

Expo Go cannot run this app, because Google sign-in and the widget need native code. Connect a phone with USB debugging on, or start a virtual phone in Android Studio, then:

```powershell
npx expo run:android
```

On Windows, a local build can stop with `ninja: error: mkdir ... No such file or directory`, because some file paths get too long. To avoid it:

1. Build from a short folder such as `C:\illam`.
2. In Android Studio, open **SDK Manager**, **SDK Tools**, tick **Show Package Details** and install **CMake 3.31.6**.
3. Run `npx expo prebuild -p android`, then add this to the end of `android/app/build.gradle`. The `android` folder is generated, so add it again if you regenerate it.

   ```groovy
   android {
       externalNativeBuild { cmake { version "3.31.6"; buildStagingDirectory "C:/illam/x" } }
   }
   ```

To make an APK to share with staff:

```powershell
npx eas-cli@latest build -p android --profile preview
```

EAS does not read your `.env`. Add the same values first with `npx eas-cli@latest env:push --environment preview --path .env`.

## Good to know

- **Reminders are planned on each phone** for the next 45 days and refreshed whenever the app opens. Open it at least once a month.
- **Home-screen widget**: hold an empty spot on the home screen, choose **Widgets**, then **Illam**. It updates when the app is open.
- **Saving needs internet.** If a save fails, nothing was stored, so try again.
- **Rent is due on the 1st of every month.** Someone who joins mid-month pays one full month first, and on the next 1st only the days left. Joined 20 December: full rent on the day, 11 of 31 days on 1 January, full rent from 1 February.
- **Part payments are carried forward**, and paying extra covers later months.
- **Aadhaar is required to add anyone**, so Storage must be set up first.
- **Images are shrunk before upload** to a few hundred KB. PDFs are sent as they are, up to 5 MB.
- **Advance is not income.** It counts as income only if you keep some of it when the person leaves.

## Checks for developers

| Command | What it checks |
| --- | --- |
| `npm test` | Rent, billing, dates and reminder logic |
| `npm run test:rules` | Security rules (needs `firebase-tools` installed and Java) |
| `npm run typecheck` and `npm run lint` | Types and code style |
