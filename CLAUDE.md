# CLAUDE.md — guide for working on this website

This is the personal website of **Dennis Appiah** (formal name: Ansah Dennis Appiah), a BSc Geomatic Engineering student at KNUST, Kumasi, Ghana. He is a geospatial systems developer, a flood-risk and urban-sanitation researcher, and President of the Rural STEM Education Development Club (RSEDC).

## Stack and hosting
- Plain HTML, CSS and vanilla JavaScript. There is no framework, no npm and no build step. Keep it that way unless Dennis asks otherwise.
- Hosted on **Cloudflare** (Workers static assets, live at https://dennisappiahansah.daappiah11.workers.dev) from a **GitHub** repository; each push deploys automatically. Redirects and headers are in `_redirects` and `_headers`. (Netlify was used before; `netlify.toml` is kept only as a backup.)
- Content is edited through **Pages CMS** (app.pagescms.org), which commits to GitHub. Its config is `.pages.yml`.
- Run locally with VS Code Live Server. The pages `fetch()` the JSON content files, so `file://` doesn't work.

## Architecture
- **Content lives in `content/*.json`**: settings, profile, home, about, projects, research, volunteer, gallery, posts, services.
- `js/main.js` loads all the content files (`loadAll`) and then calls `start(S)`, which renders the header, the footer and the current page. The page is chosen by `<body data-page="...">`, which maps to a renderer function in `R`.
- Blog: `content/posts.json` is a list of posts. `post.html?p=<slug>` renders one post. The slug comes from `slug` or, if that is empty, from `title`. The home page `#home-posts` carousel and `blog.html` list published posts, featured first, then newest first.
- Links and buttons everywhere are objects `{label, url, style}`, where `style` is `button` (gold), `outline` or `link`, and are rendered by `linkHtml()`.
- Rich text (`about.body`, `posts[].body`) is Markdown, rendered by the small `md()` function in main.js. HTML strings are passed through as-is.
- Uploaded media goes to `assets/uploads/` and is saved as `/assets/uploads/...`. The `src()` function strips the leading slash so paths work locally too.
- Themes: `[data-theme="gold"|"stone"|"earth"]` CSS variables at the top of `css/style.css`, chosen by `content/settings.json → theme`.

## Built-in admin (local)
- `admin_server.py` uses only the Python standard library. It serves the site and `/admin/` on 127.0.0.1:8000, with an API at `/api/save/<file>`, `/api/upload?name=` and `/api/publish` (git add, commit, pull --rebase, push). It writes backups to `content/.backups/`, which git ignores.
- The admin UI in `admin/` (index.html, admin.css, admin.js) builds its forms from **`admin/schema.json`**, which mirrors `.pages.yml` with components expanded.
- **When adding a content field, update all four:** the JSON in `content/`, `.pages.yml`, `admin/schema.json` and the renderer in `js/main.js`.
- The profile has `photo` (hero portrait) and `logo` (menu mark and favicon; falls back to `initials`).
- Banners: every page can have a full-width photo banner with a fixed shape (`settings.banner_shape`: slim/standard/tall; standard = 16:9 on phones, 21:9 on laptops; CSS `.banner` with `aspect-ratio`, set by `<html data-banner>`). Only the page title sits on the photo; everything else sits below it. Home uses `home.hero_image`/`hero_focus` (the H1 is `home.hero_name`, and `headline`/`headline_highlight` form the tagline below). The other pages use `content/banners.json` → `{about, projects, research, volunteer, blog, gallery, contact}: {image, focus}`. `addBanner()` in main.js builds the banner and moves the page's h1 into it. Darkness comes from `settings.banner_overlay`. The laptop admin renders focus fields with a click-to-frame picker (`widget: "focus"`, `image_field`).
- Alignment: `settings.title_align` (left/center) and `settings.text_align` (left/center/justify) become `<html data-title-align>` and `<html data-text-align>`; the rules are in the TEXT ALIGNMENT section of style.css.
- Booking calendar: `content/availability.json` (intro, `periods[]` {label, from, to, status busy|limited, note}, `weekly_off` {monday…sunday: bool}, min_notice_days, months_ahead, `in_person_locations[]`, allow_other_location) feeds `bookingCalendar()` in main.js, which renders `#booking-cal` on the Contact → Book tab, fills the hidden `#b-date`, and builds the meeting-place options. "In person — somewhere else" shows `#b-location`, and its text is merged into `meeting_format` before sending. Hidden inputs with `data-required-msg` are checked in `bindForms()`.
- Buttons wrap 2–3 per line on phones (`.btn-row`); never make them full width.
- Font sizes: `settings.text_size`/`heading_size` set the CSS vars `--ts`/`--hs` (percent), and `home.name_size`/`headline_size` set `--name-scale`/`--tag-scale`. In style.css, every px font-size is `calc(Npx * var(--ts, 1))` and every clamp heading is `* var(--hs, 1)`; keep that pattern for new rules.
- Online, `_redirects` sends `/admin/*` to app.pagescms.org.

## Rules when editing
1. **When adding a new content field, update all four:** `content/*.json`, `.pages.yml`, `admin/schema.json` and `js/main.js`. If a field is missing from those, it won't show in one of the admin panels.
2. Keep `.pages.yml` valid YAML. Reuse the `link` component for any link or button field.
3. **Never invent facts** about Dennis: no awards, dates, publications or numbers he hasn't given.
4. **For a new page:** copy an existing page such as `research.html`, change `data-page`, `<title>` and the meta description, add an `R.<page>` renderer, add a content file plus a `.pages.yml` entry, and add the page to `NAV` in main.js.
5. Keep the design language: Fraunces for headings, Manrope for body text, JetBrains Mono for labels; dark and light sections alternate; use the CSS variables (`var(--accent)` and so on), never hard-coded colours. Reuse the existing classes (`.section--dark/.section--light`, `.btn--primary/.btn--ghost`, `.post-card`, `.carousel`, `.reveal`…).
6. Escape any content inserted with innerHTML using `esc()`.
7. Keep it responsive: test at 320, 375, 768, 1024, 1366 and 1920px. Screen-size tuning lives at the end of `css/style.css` (the SCREEN-SIZE TUNING section). Use `minmax(0,1fr)` grid tracks and avoid fixed widths.
8. Forms (newsletter, contact, booking) POST JSON as `text/plain` to `settings.forms_url`, a Google Apps Script web app (`google-apps-script/Code.gs`) that stores everything in Dennis's Google Sheet. Actions are `subscribe`, `contact` and `booking`; the admin-only actions need a key. The admin's **Newsletter & inbox** section (`NL` in admin.js) calls `/api/newsletter/call` on `admin_server.py`, which adds the key from `admin/secrets.json` (gitignored) and forwards the request to Apps Script. Newsletters are HTML emails built in `NL.emailHtml()`; Apps Script fills in `{{name}}` and `{{unsubscribe_url}}`. After changing Code.gs, Dennis must redeploy it as a new version.

## Dennis's preferences
- He prefers complete, ready-to-paste files and short, clear explanations: which file to change, what to paste, and what he should see when it works.
- After code changes, remind him to commit and push (Source Control → Commit → Sync). If he has edited in the admin panel, he should **Pull** first.
- Contact: daappiah11@gmail.com · +233 55 355 8504 · Kumasi, Ghana (Africa/Accra time zone).
