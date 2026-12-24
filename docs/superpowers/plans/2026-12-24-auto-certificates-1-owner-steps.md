# Automatic certificates: your steps for the certificate app

Do these in order. Nothing is sent to a student until step 9, and only if you choose Live.

1. **Share the Sheets folder (once).** In Google Drive, signed in as `pz.academy9@gmail.com`, open `PZ Academy`, then `Landing Sheets`. Share that folder with `pharmacozymeofficial@gmail.com` as **Editor**. Sheets inside it are then shared by themselves. Keep Sheets you make by hand in that folder too.
2. **Publish the privacy fix first, on its own.** It is waiting on the branch `why-certificates-page`. Until it is published, the live site shows certificate holders' emails to anyone who asks in the right way. Tell Claude "publish the privacy fix".
3. **Update the Google script, before publishing the rest.** Signed in as `pharmacozymeofficial@gmail.com`, open the Apps Script project.
   - Replace all its code with the file `apps-script.js`, then save.
   - Choose **Deploy**, **Manage deployments**, the pencil, **New version**, **Deploy**. This keeps the same address. Do not choose "New deployment".
4. **Check the script's password.** In the same project: **Project Settings**, **Script Properties**. `APPS_SCRIPT_SECRET` must be there, and must be the same as `APPS_SCRIPT_SECRET` in the certificate app's Vercel settings. Without it, anyone who finds the address can use the script. If it is missing, the order matters: add it in Vercel first, publish, and only then add the same value to the script. The other way round, Sheets and Drive stop working until you publish.
5. **Add the shared password.** In Vercel, open the certificate app, then **Settings**, **Environment Variables**. Add `CERT_BRIDGE_SECRET` with a long random value of 32 characters or more. Keep it: PZ Academy needs the same value later. Do not send it in chat or email.
6. **Publish automatic certificates.** Tell Claude "publish automatic certificates". Do this after step 5, because Vercel only reads new values when it publishes.
7. **Add the signatures.** In the certificate app, open **Automatic**. Add each mentor: name, title, and a photo of the signature in dark ink on white paper. Only the signature: no name and no line. Press **See the sample**, check it, then **Save**. Your staff can add mentors too; only you can change or remove them.
8. **Prepare the templates.** Open **Templates**, then **Edit Positions** on the one you want.
   - Press **Add signature box** and put it in place.
   - For each changing text, press **Add Custom Text** and choose it under **Certificate detail**. Every kind needs `Signer Name`. Most need `Program Title`. A module also needs `Module Number` and `Module Title`. The Master title needs `Master Title`.
   - Press **Preview PDF**. The sample titles are long on purpose. Then save.
   - Go back to **Automatic** and choose the template for each kind. It should say **Ready**.
9. **Start in Test.** On **Automatic**, under **Sending**: choose the sender email, type your test student's email, press **Save emails**, then choose **Test**. Only that email can get a certificate. Leave it on Test until you have seen a good one.

Nothing starts by itself yet: PZ Academy's part comes next (plan 2).

**To stop everything at any time:** Automatic, Sending, **Off**.
