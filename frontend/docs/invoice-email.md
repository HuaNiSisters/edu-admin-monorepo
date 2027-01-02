# Student invoice email with Gmail

The student payment dialog sends the existing PDF through one authorized Gmail account. Staff can select the student and up to two parents. Duplicate addresses appear once. Previous sends and unconfirmed requests are recorded per payment group. A send marked sent means Gmail accepted the message.

## Connect the sending account

1. In Google Cloud Console, create or select a project and enable the Gmail API.
2. Configure the OAuth consent screen. For an external app in Testing, add the sending Gmail account as a test user. Google says testing authorizations can expire after seven days. Review publishing and verification requirements for ongoing use.
3. Create an OAuth client with application type **Desktop app**. Download its JSON credentials to a private location outside this repository.
4. Sign in to the Supabase CLI with access to the target project. From `backend`, run the command below, replacing the credentials path and project reference. The current student page targets `ciyyecxvvnfmbkmhmxhd`.

   ```sh
   node scripts/connect-invoice-gmail.mjs /private/path/client.json ciyyecxvvnfmbkmhmxhd manhua.lu64@gmail.com
   ```

5. Open the printed Google authorization URL, choose the specified Gmail account, and grant permission to send mail. The script checks the account and stores the refresh token and client credentials in Supabase Edge Function secrets. Keep the downloaded JSON private.
6. Apply pending Prisma migrations and deploy the function from `backend` if they are not already deployed.

   ```sh
   npx prisma migrate deploy
   supabase functions deploy send-student-invoice --project-ref ciyyecxvvnfmbkmhmxhd --use-api
   ```

The Edge Function uses `INVOICE_EMAIL_FROM`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, and `GMAIL_REFRESH_TOKEN` from Supabase secrets. Local `.env` values alone do not configure the hosted function. Re-run authorization if Google revokes or expires the token. Never put these credentials in frontend environment variables or commit them.

The function checks staff roles and verifies selected addresses against current student contacts. Gmail does not provide a send idempotency key. After an unconfirmed send, check the sender's Gmail Sent folder before starting another send to avoid duplicates.

## References

- [Google desktop OAuth flow](https://developers.google.com/identity/protocols/oauth2/native-app)
- [Gmail sending messages](https://developers.google.com/workspace/gmail/api/guides/sending)
- [Google OAuth testing status](https://support.google.com/cloud/answer/15549945)
