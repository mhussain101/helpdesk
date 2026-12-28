# Keep files in Amazon (#195)

For the owner, once, **before merging #195**. About ten minutes. Why Amazon:
[ADR 0008](../adr/0008-amazon-for-email-and-files.md).

Files on tickets go in the two private stores that already keep incoming email, `chatnow-store-<account>-eu-west-2` in London and
`chatnow-store-<account>-eu-central-1` in Frankfurt, each workspace's in its own data region. `<account>` is the account's 12 digits. The
browser uploads a file straight to the store, into the folder `uploads`. When the message is saved, the app copies the file into the
ticket's own folder, under `files`.

## 1. The stores (in London, then in Frankfurt)

This lets the app's pages upload, and deletes an upload that nobody attached after a day.

1. Open <https://console.aws.amazon.com/cloudformation/> and pick the region at the top right: Europe (London) first.
2. Open the stack `chatnow-receiving` → Update → **Replace existing template** → Upload a template file:
   [`189-amazon-receiving.yaml`](189-amazon-receiving.yaml), the one on #195's branch. Next.
3. Under WebhookUrl, leave **Use existing value** ticked. Next, Next.
4. On the last page, look at the changes. There must be only one: `Store`, "Modify", with Replacement "False". If there is anything
   else, press Cancel and tell Claude what it lists. Otherwise Submit, and wait for `UPDATE_COMPLETE`.
5. Do steps 2 to 4 again in Europe (Frankfurt).

## 2. The access key's rights

1. Open <https://console.aws.amazon.com/iam/> → Users → `chatnow-app` → Add permissions → Create inline policy → **JSON**.
2. Paste this, with your 12 digits in place of each `ACCOUNT` (four times). Next.

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
         "Resource": [
           "arn:aws:s3:::chatnow-store-ACCOUNT-eu-west-2/uploads/*",
           "arn:aws:s3:::chatnow-store-ACCOUNT-eu-west-2/files/*",
           "arn:aws:s3:::chatnow-store-ACCOUNT-eu-central-1/uploads/*",
           "arn:aws:s3:::chatnow-store-ACCOUNT-eu-central-1/files/*"
         ]
       }
     ]
   }
   ```

3. Policy name `chatnow-files`. Create policy. It gives no right to the raw emails, nor to list what is in a store.

## 3. Vercel

1. The `helpdesk` project → Settings → Environment Variables. `AMAZON_ACCOUNT_ID` must be there for **all of Preview**
   (it is, once [#188's guide](188-amazon-email.md) part 2 is done). If you add it now, redeploy the PR's preview.
2. Add the same `AMAZON_ACCOUNT_ID` for **Production** too, before the batch is merged. Without it, attaching a file on the live site
   says "… couldn't be uploaded. Try again." Email isn't affected: the live site stays on Resend until `MAIL_SERVICE` is set.

Then follow TC-195-02 on the preview.

## If a file can't be uploaded

- **"… couldn't be uploaded. Try again."**, and Vercel's log says that the settings must all be set: part 3.
- The log says "has no such file, or the access key has no right to it": part 2. Check the 12 digits and both regions.
- Nothing in the log: the browser was stopped before the store. Part 1, in that workspace's region.
