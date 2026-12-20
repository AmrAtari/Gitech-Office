# Testing WhatsApp with your own phone

Your phone plays the **client**. Meta's free **test number** is the sender. Your own number is not used as the sender: registering it with the WhatsApp Business Platform would take it off the normal WhatsApp app on your phone.

About 15 minutes. You do steps 1–4 in your browser; the office does the rest.

## 1. Create the Meta app (once)

1. Go to **developers.facebook.com** and log in with your Facebook account. Accept the developer terms if asked.
2. **My Apps → Create app**. Choose the use case **Connect with customers through WhatsApp** (or type "Business" and add WhatsApp). Name it, e.g. "GITECH Office".
3. When asked for a business portfolio, pick yours or create one (name of the company is enough for testing).
4. In the app, open **WhatsApp → API Setup**. Meta has already created a **test number** for you.

## 2. Add your phone as a test recipient

On **WhatsApp → API Setup**, under **To**, choose **Manage phone number list → Add phone number**, enter your WhatsApp number and type the code WhatsApp sends you. (The test number can only message up to 5 numbers you add this way.)

## 3. Copy three values into `.env.local`

Open `.env.local` in the project folder with Notepad and fill in:

| Setting | Where to find it |
| --- | --- |
| `WHATSAPP_PHONE_NUMBER_ID` | API Setup page, under the test number: **Phone number ID** |
| `WHATSAPP_TOKEN` | API Setup page: **Generate access token** (lasts 24 hours; generate a new one when it expires) |
| `WHATSAPP_APP_SECRET` | **App settings → Basic → App secret → Show** |

`WHATSAPP_VERIFY_TOKEN` is already filled in. Leave it.

Keep these values private: the token and the app secret work like passwords. Don't paste them into chats or emails.

Save the file, then **restart the office** (close the RUN.bat window and run it again).

## 4. Connect the replies (webhook)

1. On the office dashboard, click **Technician link**. Under **WhatsApp** it shows the **Callback URL** (`https://….trycloudflare.com/gitech-office/v1/channels/whatsapp/`).
2. In the Meta app, open **WhatsApp → Configuration → Webhook → Edit**:
   - **Callback URL:** paste the address from the dashboard.
   - **Verify token:** the `WHATSAPP_VERIFY_TOKEN` value from `.env.local`.
   - Click **Verify and save**. If the office is running, Meta accepts it.
3. Under **Webhook fields**, click **Manage** and subscribe to **messages**.

The free tunnel address changes every time the office restarts. **After each restart, paste the new Callback URL into Meta again** (step 4.2). A fixed address removes this step later.

## 5. Test it

1. **From your phone, send any message (e.g. "hi") to the test number** shown on the API Setup page. Without an approved template, WhatsApp only lets the business write to someone who wrote to it in the last 24 hours. This opens that window.
2. Open the technician link and send a report with **your number** as the client's WhatsApp number.
3. Your phone receives the Arabic + English message with a **Rate the visit** button. Pick a rating, or reply with e.g. `4 good work`.
4. The dashboard shows the rating and comment on the report within a minute (or press Refresh). A rating of 1–3 is labelled **Complaint** and goes to the Team Leader.
   - Replying `STOP` records that the client does not want messages.
   - The report's WhatsApp status moves from queued to sent, delivered and read.

If the message doesn't arrive, open the report on the dashboard: the WhatsApp box shows the error. The usual ones:

| Error | Fix |
| --- | --- |
| `[131047]` more than 24 hours… | Send "hi" from your phone to the test number again (step 5.1), then **Retry** on the report. |
| `[131030]` not on the allowed list | Add your number as a test recipient (step 2). |
| `[190]` token expired | Generate a new token, put it in `.env.local`, restart. |

## Going live with real clients (later)

- Your own GITECH business number (not used on the normal WhatsApp app), with an approved display name.
- **Business verification** in Meta Business Settings.
- **An approved message template**, so the first message reaches clients who never wrote to you. Create it in **WhatsApp Manager → Message templates**, with body variables `{{1}}` client, `{{2}}` building, `{{3}}` visit date, for example:
  > Hello {{1}}, the GITECH maintenance team visited {{2}} on {{3}}. Please rate the visit from 1 to 5 and add a comment if you wish. / مرحباً {{1}}، زاركم فريق صيانة GITECH في {{2}} بتاريخ {{3}}. نرجو تقييم الزيارة من 1 إلى 5.

  Then set `WHATSAPP_TEMPLATE_NAME` (and `WHATSAPP_TEMPLATE_LANG`) in `.env.local`. Clients reply with a number, which the office reads.
- A **permanent access token** (a system user in Meta Business Settings), a payment method, and a **fixed public address** for the webhook.
