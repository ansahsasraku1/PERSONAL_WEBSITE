# Setup guide

There are two ways to edit your website. Both edit the same content.

| | **Your computer's admin** | **Online editor (Pages CMS)** |
|---|---|---|
| Where | Your laptop: VS Code or a double-click | Any browser, including your phone |
| Open with | `start-admin.bat` (Windows) / `start-admin.command` (Mac) | https://app.pagescms.org |
| Goes live | Click **Publish online** in the admin | Automatically when you click Save |
| Needs | Python installed | Site on GitHub (Step 2 below) |

---

## Part A: Run the website and the admin on your computer

### 1. Check that Python is installed
Open a terminal in VS Code (**Terminal → New Terminal**) and type:
```
python --version
```
If you see `Python 3.x`, you're ready. If not, install it from https://www.python.org/downloads/ and **tick "Add python.exe to PATH"** during installation. Then close and reopen VS Code.

### 2. Start the admin
Use any one of these:
- **Double-click** `start-admin.bat` (Windows) or `start-admin.command` (Mac), or
- In the VS Code terminal, type `python admin_server.py`, or
- In VS Code, press **Ctrl+Shift+B** (this runs the "Start website admin" task).

Your browser opens the admin at **http://localhost:8000/admin/**. Your website is at **http://localhost:8000/**.

> Keep the black terminal window open while you edit. Closing it stops the admin.

### 3. Edit anything
- **My profile & social links:** upload your **profile photo**, your **logo** (it replaces the "DA" in the menu and becomes the browser-tab icon), your **CV**, and your contact details and social links.
- **Home page / About page:** every headline, paragraph, number and button.
- **Blog posts:** click **+ New post**, then add a title, a cover picture, a summary, the full story and links or buttons.
- **Projects, Research, Volunteering, Gallery, Services:** add, edit, reorder (↑ ↓), duplicate (⧉) or delete (✕).
- **Site settings:** colour theme (gold, grey or brown), form links and booking link.

Click **Save** (or press **Ctrl+S**), then refresh the website tab to see your change.

Good to know:
- Big photos are shrunk automatically before upload, so the site stays fast.
- Every save keeps a backup of the old version in `content/.backups/`.
- For any link, choose **Gold button**, **Outline button** or **Text link** under "Show as".

### 4. Put your changes online
Once Part B is done, click **Publish online** in the admin. It sends your changes to GitHub, and Netlify updates your live site about a minute later.

---

## Part B: Put the website online (one time, about 20 minutes)

### Step 1: Install Git
Download it from https://git-scm.com and accept the default options. Restart VS Code afterwards.

### Step 2: Put the folder on GitHub
1. In VS Code, click the **Source Control** icon on the left.
2. Click **Publish to GitHub** and sign in.
3. Choose a **public** repository and name it `personal-website`.

The admin's sidebar should now say **"Connected to GitHub ✓"**.

### Step 3: Go live with Netlify
1. Go to https://app.netlify.com, **sign up with GitHub**, then **Add new site → Import an existing project → GitHub → personal-website**.
2. Leave the build settings empty and click **Deploy**.
3. Go to **Site configuration → Change site name** and type `dennisappiah`. Your site is now at **https://dennisappiah.netlify.app**.

### Step 4 (optional): Edit from your phone with Pages CMS
Go to https://app.pagescms.org, sign in with GitHub, and open `personal-website`. Bookmark it on your phone. It shows the same sections as your computer's admin and saves straight to the live site.

> Visiting `dennisappiah.netlify.app/admin` online takes you to Pages CMS automatically. The computer admin only runs on your own machine.

### Step 5: Newsletter & forms
See **Part C** below. It takes about 10 minutes.

---

## Part C: Newsletter & forms (one time, about 10 minutes)

Subscribers, contact messages and booking requests are saved in a **Google Sheet in your own Google account**. Newsletters are sent from **your Gmail**. Nobody else is involved, and it's free.

### C1. Create the Sheet and paste the script
1. Go to https://sheets.new and name the sheet **Website subscribers**.
2. Click **Extensions → Apps Script**.
3. Delete everything in the editor. Open `google-apps-script/Code.gs` from your website folder in VS Code, copy all of it, and paste it in.
4. Click **💾 Save**.

### C2. Run the setup
1. In the toolbar's function menu, choose **setup**, then click **▶ Run**.
2. Google asks for permission. Click **Review permissions**, choose your account, then **Advanced → Go to… (unsafe) → Allow**. This is normal for your own scripts.
3. Open the **Execution log** at the bottom and copy the **ADMIN KEY**. Keep it private.

### C3. Deploy it as a web app
1. Click **Deploy → New deployment**, click the ⚙ next to "Select type", and choose **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**. ("Anyone" only lets people *subscribe* or *send you a message*. Everything else needs your admin key.)
3. Click **Deploy** and copy the **Web app URL** (it ends with `/exec`).

### C4. Connect your site and your admin
1. In your admin, open **Site settings**:
   - Paste the URL into **Forms & newsletter URL**.
   - Put your live address (for example `https://dennisappiah.netlify.app`) in **Your live website address**.
   - Click **Save**.
2. Open **Newsletter & inbox → ⚙ Connect**, paste the **ADMIN KEY**, and click **Save & test connection**. You should see "✓ Connected!".
3. Click **Publish online** so your live website's forms start using it.

### Using it
- **Visitors** type their email and tap **Subscribe**. They're saved instantly and get a short welcome email.
- **Subscribers tab:** see everyone, search, remove, add someone by hand, or **Export CSV**.
- **Messages tab:** contact and booking requests, with Reply and WhatsApp buttons. You also get an email for each one.
- **Write newsletter:** add a subject, write your message, and optionally **+ Insert a blog post**. Use **Preview email**, then **Send test to me**, then **Send to N subscribers**.
  - Write `{{name}}` to greet each person by first name.
  - Every email includes an **Unsubscribe** link, and people who use it are removed automatically.
- **Daily limit:** free Gmail sends about **100 emails a day**. With more subscribers than that, the admin sends what it can and shows **Continue sending** for the next day. Nobody gets the email twice.
- **Settings in the script:** at the top of `Code.gs` you can switch the welcome email or the alerts on or off. After changing the script, use **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**, and the URL stays the same.

> Your admin key is stored only in `admin/secrets.json` on your computer. It is never uploaded to GitHub.

## If you edit in both places
If you used Pages CMS on your phone, the computer admin's **Publish online** button pulls those changes in first, so nothing gets lost. If you edit code in VS Code, click **Sync** in Source Control before you start.

## Troubleshooting
- **"Port 8000 is busy":** the admin is already running in another window. Use that one, or close it.
- **The page says "content couldn't load":** open the site through the admin server or Live Server, not by double-clicking the HTML file.
- **Publish says "not connected to GitHub":** do Part B, Step 2.
- **Publish asks for a login or fails:** in VS Code, click **Sync** once to sign in to GitHub, then try again.
- **I want an old version back:** copy the file you need from `content/.backups/` over the one in `content/`.

## Later: your own domain
Buy a domain (for example `dennisappiah.com`, about $10–15 a year) and add it in Netlify under **Domain management**. Nothing in the website changes.
