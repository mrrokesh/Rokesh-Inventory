# Settings, users and permissions

Settings are reached from the **gear icon** (top right) or **Settings** at the bottom of the left menu. Only administrators can change most settings.

## Organization profile

Your company name, address, logo, GST registration, PAN, currency, fiscal year and time zone. These appear on printed documents.

- **Fiscal year starts** – in India this is usually **April**.
- **GST registered** – tick this and enter your GSTIN if you're registered.
- **Allow stock to go below zero** – leave this **off** unless you really need to sell before recording stock.

## Inventory preferences

Under **Settings → Organization profile → Inventory preferences**:

- **Negative stock**: whether sales can go ahead when the system shows not enough stock.
- **Stock valuation**: how the cost of stock is worked out.
  - **FIFO** (first in, first out): the oldest stock is used first, at the price you paid for it.
  - **Weighted average cost**: every unit of an item in a warehouse has the same cost, the average of everything in stock. It's recalculated whenever stock comes in.

  You can switch at any time. When you switch to weighted average, current stock gets its average cost straight away. Past sales are not changed.
- **Inventory start date**: stock can't be recorded with an earlier date. Set it once your opening stock is in, so nobody accidentally back-dates a bill or adjustment and changes your opening figures. Leave it empty for no limit.
- **Item names**: tick *Allow more than one item with the same name* if you really need it (for example the same product from two brands). Otherwise the app stops you from creating a second "Office Chair". SKUs must always be different.

## Foreign currencies (customers and vendors abroad)

1. **Settings → Currencies → + New currency**: pick the currency (e.g. USD) and enter today's rate, *1 USD = 83.25 INR*.
2. On the customer or vendor, set **Currency** to it (on the *Other details* tab).
3. Their estimates, orders, invoices, bills, credit notes and payments are now in that currency. Each document shows an **Exchange rate** box, pre-filled with the saved rate. Change it if the rate on the day is different.

What happens behind the scenes:
- Item prices (kept in rupees) are converted into the customer's currency when you add the item.
- **Stock cost** of goods bought in a foreign currency is converted to rupees with the rate on the bill or purchase order.
- **Reports and the dashboard** always show rupees. Each document is converted at its own rate.
- A payment is in the same currency as the contact's invoices or bills, with the rate you actually got.
- Once a contact has transactions, their currency can't be changed, so their invoices and payments never mix currencies. For a different currency, create a separate contact.

Update the rates in **Settings → Currencies** whenever you like. Old documents keep the rate they were made with.

**Exchange gain or loss.** If a $100 invoice was made at ₹83 and the customer pays when the dollar is ₹85, you receive ₹200 more than the invoice was worth. That's an exchange gain. The opposite is a loss. Bills work the other way round: paying a euro bill when the euro is cheaper is a gain. You can see it:
- on the payment page (*Exchange gain on this payment*),
- in **Reports → Exchange Gain or Loss**, which lists every settlement and also shows what open invoices and bills would gain or lose at today's rate (*unrealized*),
- as its own line in the **Profit and Loss Summary**.

## Taxes

Add every tax rate you charge, e.g. GST5, GST12, GST18, GST28. Then pick the right tax on each item; orders and invoices calculate tax automatically.

## Warehouses

Add each place you keep stock. One is the **Primary** warehouse – new orders use it by default. You can't delete a warehouse that has transactions; mark it **Inactive** instead.

## Units, number series and shipping carriers

- **Units** – the list of units (pcs, box, kg…) offered on items.
- **Number series** – the prefix and next number for each document, e.g. `INV-000001`. Change this if you're moving from another system and want to continue your numbering.
- **Shipping carriers** – the couriers you use. Add a tracking URL containing `{tracking}` (for example `https://www.delhivery.com/track/package/{tracking}`) and tracking numbers become clickable links.

## Invite your team

1. Go to **Settings → Users** and press **+ Invite user**.
2. Enter their name, email and **Role**.
3. Press **Invite**. An invitation link is copied to your clipboard.
4. Send the link to them (email, WhatsApp…). They open it, choose a password and they're in.

If the link is lost, press **New link**.

### Signing in with an email code

On the sign-in page, choose **Email code**, enter your email and press **Email me a code**. A 6-digit code arrives in a few seconds (check spam too). Type it in and press **Verify and sign in**. Codes expire after 5 minutes; **Resend code** sends a new one after 30 seconds.

### Sign in with fingerprint, face or device lock (passkeys)

Sign in once with your password, then go to **My profile → Fingerprint, face or device lock** and press **Add a passkey on this device**. Your phone or computer asks for your fingerprint, face, PIN or screen lock. Next time, press **Sign in with fingerprint, face or device lock** on the sign-in page: no email or password needed.

- Add a passkey on each device you use (phone, laptop). Remove one there if a device is lost.
- Your fingerprint or face never leaves the device; the app only stores a public key.

### Sign in with Google

Press **Continue with Google** on the sign-in page and choose your Google account. It works when your Google email is the same as the email on your account here. On the sign-up page, Google fills in and confirms your email, so you don't need an email code.

### Someone forgot their password

They can reset it themselves: on the sign-in page, press **Forgot password?**, enter their email, then type the 6-digit code from the email and choose a new password. They are signed in straight away and get an email confirming the change.

An administrator can also go to **Settings → Users**, press **Password reset link** next to their name, and send them the link.

## Roles: who can do what

Each user has one role. The standard roles are:

| Role | Can |
|---|---|
| **Admin** | Everything, including settings and users. |
| **Manager** | All sales, purchasing, stock and reports. No user management. |
| **Sales User** | Customers, sales orders, packages, invoices, payments received, returns. |
| **Purchase User** | Vendors, purchase orders, receives, bills, payments made, vendor credits. |
| **Warehouse User** | Stock adjustments, transfers, packing, shipping and receiving. |
| **Accountant** | Invoices, bills, payments, credits and all reports. |

To change what a role can do, go to **Settings → Roles & permissions**, press **Edit permissions** and tick the boxes (view, create, edit, delete, approve, export, import) for each area. You can also create new roles.

> **Tip:** Give people the smallest role they need. Someone who only packs boxes doesn't need to see your profit report.

## Back up your data

Go to **Settings → Data backup** and press **Download backup (.xlsx)**. You get one Excel workbook with a sheet each for items, stock by warehouse, customers, vendors, warehouses, every sales and purchase document, invoice and bill lines, payments, adjustments, transfers and the full stock history. Attached files (images, PDFs) are not included. Only administrators can download a backup, and each download is recorded in the audit log.

## Your own profile

Click your initials (top right) → **My profile** to change your name or password, and choose Light / Dark appearance.
