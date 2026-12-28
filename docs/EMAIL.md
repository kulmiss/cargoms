# Emails: reports and alerts for the team

CargoMS can send **reports** (the numbers of the day, week and month) and **alerts** (something needs you) by email.
Customers get no emails. They get SMS and WhatsApp, as before.

You need: the super admin login, and an email account. Start with Gmail. It is free and takes about 10 minutes.

---

## Step 1. Make an App password in Gmail

An *App password* is a second password, only for this system. You can delete it at any time, and your normal Gmail password stays secret.
It is best to make a **new Gmail address** only for this, like `mycompany.reports@gmail.com`.

1. Log in to that Gmail address. Open <https://myaccount.google.com/security>.
2. Turn on **2-Step Verification**. (Google shows App passwords only when it is on.)
3. Open <https://myaccount.google.com/apppasswords>.
4. Type a name, for example `CargoMS`. Press **Create**.
5. Google shows 16 letters. Copy them now. Google does not show them again.

Never send this password to anyone. Type it only in Settings > Email.

## Step 2. Type it in CargoMS

1. Log in as the **super admin**. Open **Settings > Email**.
2. "Who sends your emails?": pick **Gmail**.
3. Type the Gmail address, and paste the App password.
4. Press **Save email account**.
5. Under "Test it", type your own address and press **Send a test**. Look in the inbox, and in the spam folder too.

If the test fails, the page says why in easy words:

| What you see | What to do |
|---|---|
| Gmail does not accept this login | You typed the normal password. Make an App password (Step 1). |
| The login or the password is wrong | Type both again. |
| The email server does not answer | Check the internet. Some internet companies block emails: ask them. |
| Too many emails for now | Nothing. The system tries again later. |

## Step 3. Type the addresses of the people

- **Owner and branch managers:** open **Workers**, press the worker, and type the email address. Or each person does it alone: press your name at the top, then **My emails**.
- **Accountant:** open **Settings > Rules**, box "Email of the accountant". The accountant needs no login.

Check each address well. The emails hold money numbers. A new address gets a short hello, so you see that it works.

---

## Who gets what

| Email | When | Who |
|---|---|---|
| Morning report | Every day at 7:00 | Owner (all branches), branch manager (own branch) |
| Weekly report | Monday at 7:00 | Owner |
| Monthly money and VAT | First day of the month at 7:00 | Owner, accountant |
| A refund waits for your answer | At once | Owner |
| Money check: the money is not right | At once | Owner, manager of that branch |
| Money check not confirmed | The next morning, after 10:00 | Owner, manager of that branch |
| Backup failed, or a system problem | At once (the backup: after 30 minutes), and again when it works | Super admin only |
| A new version is ready | Within about 1 hour | Super admin only |
| New login to your account from a new device | At once | The owner or super admin who logged in |

- The report emails are short: first what needs you (in red), then the money, then one line for each branch. They compare with the day, week or month before.
- An email shows 12 branches at most. The rest is in the files, or in the system under Reports.
- The button "Open CargoMS" is only there when the system has a real web address. On `localhost` it is hidden, because the link would not open on a phone.
- Counter workers and drivers get no emails.
- Everybody can turn off the emails they do not want, in **My emails**. Backup, system and login emails are for safety, so they stay on.
- The owner and the accountant also get an **Excel file and a PDF file** with all the details. A branch manager gets the short report in the email only, because this role may not download reports. If the role gets the right "Download reports", the files come too.
- With the Ethiopian calendar, the month is the Ethiopian month.

## Good to know

- **The computer was off at 7:00?** The report comes when it is on again: the morning report on the same day, the weekly one until Wednesday, the monthly one until day 5.
- **No internet?** Emails wait and go out later. After 1 day they are too old, and are not sent.
- **Nothing comes twice.** Each report goes to each person one time.
- **What was sent?** Settings > Email shows sent and failed emails of the last 60 days. Press **Send again** on a failed one.
- **The password is locked** (encrypted) in the database, and never shown again. If `SETTINGS_KEY` in the `.env` file is lost or changed, type the password again.
- **Turn all emails off:** Settings > Email, switch "Send emails", then Save.
- Gmail sends to about 500 people a day. That is far more than this system needs.

## Later: your own domain name

When you have a domain (like `mycompany.com`), change only Settings > Email. No new program is needed.

- **Hostinger:** make an email box, like `reports@mycompany.com`. Pick **Hostinger**, type the address and the password of that box.
- **Brevo:** add your domain there and do what Brevo asks (it adds a few lines to your domain, so your emails do not go to spam). Pick **Brevo**, and copy the login and the **SMTP key** (not the API key).
- **Another company:** pick **Other**. Ask them for the SMTP server, the port, the login and the password.

Then save, send a test, and look in the spam folder.
