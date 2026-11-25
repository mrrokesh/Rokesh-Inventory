# Email, online payments, shipping and Shopify

All of these are optional. They're set up once by an administrator in **Settings**, using **your own accounts**. Passwords and keys are stored encrypted.

## Email (send documents from the app)

Email works from the first day: until you connect your own account, the app sends through its **built-in email service**, as *Your Company Name &lt;noreply@notifications.rokeshcloud.com&gt;*, and replies go to your administrator's email address. This covers invoices and other documents, invitations, password-reset codes, sign-in codes, workflow emails and scheduled reports.

To send from your own address instead (recommended once you are set up), connect it as below. Once set up, every invoice, estimate, sales order, purchase order, credit note and challan gets an **Email** button, and invitations / password-reset links are emailed automatically.

1. Go to **Settings → Email**.
2. Pick your **email provider** (Gmail, Zoho Mail, Outlook) — the server details fill in for you — or choose *Other* and ask your provider for the SMTP details.
3. Enter your email address as the **Username** and your password.
   - **Gmail:** you must use an **App Password**, not your normal password: Google Account → Security → 2-Step Verification → App passwords.
4. Enter the **From name** (your company name) and **From email**.
5. Press **Save**, then **Send test** to check it arrives (look in spam too).

**More emails, like Zoho Inventory:**

| Email | Send it by hand | Automatic (Settings → Email → Automatic emails) |
|---|---|---|
| Payment thank-you (receipt) to a customer | Payment received → **Email receipt** | When you record a customer payment |
| Payment advice to a vendor | Payment made → **Email payment advice** | When you record a payment to a vendor |
| Account statement | Customer or vendor → **Email statement**, then choose the period | — |
| Overdue payment reminder | Invoice → **Send reminder** (shown while money is due) | On the days after the due date you choose, for example 1, 7, 15, 30 |
| Shipment notification with tracking | Shipment → **Email customer** | When an order ships, and when it is marked delivered |
| Low-stock alert to administrators | Settings → Email → **Send low-stock email now** | Once a day, when items reach their reorder level |

Automatic emails are off until an administrator turns them on. Each reminder goes at most once a day per invoice. Change the wording of any of them in **Settings → Email templates**; every email is listed under **Settings → Email → Recently sent**.

**Sending a document:** open it and press **Email**. The customer's email, a subject and a friendly message are filled in — edit if you like and press **Send**. The items, totals and tax are added below your message automatically, plus a *Pay online* or *View in portal* button when available. Every email is listed in **Settings → Email → Recently sent**.

**Your own wording:** go to **Settings → Email templates** to set the subject and message used for each kind of document. Press **Edit**, change the text and **Save**. Placeholders in double braces are replaced with the document’s details when you press **Email**: `{{contact_name}}`, `{{number}}`, `{{total}}`, `{{balance}}`, `{{due_date}}`, `{{date}}`, `{{reference}}`, `{{org_name}}`, `{{document}}`. **Reset to default** brings back the built-in wording. Only administrators can change templates.

## Razorpay (customers pay invoices online)

Customers pay by UPI, card or net banking. The payment is recorded and the invoice marked **Paid** automatically — no typing.

1. Go to **Settings → Integrations → Razorpay → Set up** and follow the three steps shown there.
2. On an unpaid invoice choose **More → Create online payment link**. The link is copied — send it to the customer. Emailed invoices and the customer portal include a **Pay online** button automatically.

> ⚠ For automatic "paid" updates, Razorpay must be able to reach your app over the internet. Your server's `APP_URL` must be the public address of the app (ask whoever hosts it).

## Shiprocket (book couriers)

1. Go to **Settings → Integrations → Shiprocket → Set up** and follow the steps (you create an *API user* in Shiprocket).
2. Pack a sales order as usual, open the package and press **Ship with Shiprocket**.
3. The app books the courier, gets the **AWB (tracking number)** and the **shipping label** (download it from the shipment page), and takes the stock out.
4. Delivery status updates automatically every 15 minutes — or press **Update Shiprocket tracking** on the Shipments page.

The customer's shipping address needs a **city, state, PIN code and 10-digit phone number**.

## Shopify (online store)

Items are matched by **SKU**, so use the same SKU in Shopify and here.

1. Go to **Settings → Integrations → Shopify → Set up** and follow the steps (you create a small private app in Shopify).
2. Choose what to do:
   - **Import new orders** – each Shopify order becomes a confirmed sales order (marked *Shopify*). New customers are created automatically.
   - **Update stock on Shopify** – your available stock is sent to Shopify, so you don't oversell.
   - **Automatically every 15 minutes** – or press **Import Shopify orders** on the Sales Orders page whenever you like.

## Connecting other software (API keys & webhooks)

For Tally, Zapier, Make, n8n or your own website, a developer can use **Settings → API keys & webhooks**:

- An **API key** lets another program read and create records here, with the permissions of the user it acts as.
- A **webhook** sends a message to another program the moment something happens (an invoice is sent, a payment arrives, stock is adjusted…).

## Text messages (SMS)

Send SMS to customers and vendors: by hand from any document, or automatically with workflow rules (for example *"Hi {{contact_name}}, invoice {{number}} for {{total}} is due on {{due_date}}"*).

Connect one SMS service under **Settings → Integrations**:

- **Twilio** works in most countries and is the easiest to set up. Enter the Account SID, Auth Token and your Twilio phone number, tick **Enabled**, **Save** and **Test connection**.
- **MSG91** is for India. Indian rules (DLT) say every SMS must follow a template registered in advance. Register a template with one variable for the text (for example *"{#var#} - Your Company"*), add it in MSG91 as a flow, then enter your Auth Key and the template ID here. Your message is placed inside the template.

Then:
- **By hand:** open an invoice, order or bill, choose **More → Send SMS**. The contact's mobile number and a short message are filled in for you. 10-digit Indian numbers get +91 automatically.
- **Automatically:** in a workflow rule, add the action **Send an SMS**.
- **Check what went out:** **Reports → SMS Sent** lists every message, who sent it, and why any failed. Each message is charged by your SMS provider, not by this app.