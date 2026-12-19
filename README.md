# Dennis Appiah — Personal Website

A fast static website with an admin panel for editing content. There is no framework and no build step.

**First time? Read `SETUP.md`.** It covers getting the site on GitHub, putting it live on Netlify, and connecting the admin panel.

## Run it + edit it
- **Double-click `start-admin.bat`** (Windows) or `start-admin.command` (Mac), or run `python admin_server.py`.
- Website: http://localhost:8000/ · Admin panel: http://localhost:8000/admin/
- Edit, **Save**, then **Publish online** (after the GitHub setup in SETUP.md).

## Where things are

```
├── index.html, about.html, projects.html, research.html, volunteer.html,
│   blog.html, post.html, gallery.html, contact.html, 404.html
├── content/            ← ALL your content (edited by the admin panel)
│   ├── posts.json        blog posts (shown in the home carousel + blog page)
│   ├── home.json         home page text, numbers, buttons
│   ├── about.json        about page, skills, timeline
│   ├── projects.json, research.json, volunteer.json, gallery.json, services.json
│   ├── profile.json      name, photo, CV, contacts, social links
│   └── settings.json     colour theme, form links, booking link
├── admin/              ← your computer's admin panel (forms from admin/schema.json)
├── admin_server.py     ← runs the site + admin locally (Python, nothing to install)
├── start-admin.bat / start-admin.command  ← double-click to start
├── google-apps-script/Code.gs  ← newsletter & forms backend (paste into Google Apps Script)
├── .pages.yml          ← online editor (Pages CMS) configuration
├── css/style.css       ← design + 3 colour themes (gold / stone / earth)
├── js/main.js          ← builds every page from the content files
├── assets/uploads/     ← photos and files uploaded from the admin panel
├── assets/images/      ← photos added manually
├── netlify.toml        ← hosting settings
├── SETUP.md            ← step-by-step setup + everyday use
└── CLAUDE.md           ← guide for Claude in VS Code
```

## How a blog post becomes a page
All posts live in `content/posts.json`. A single template, `post.html?p=<post-name>`, shows any of them. The home page carousel and `blog.html` list the published posts, pinned posts first and then newest first.
