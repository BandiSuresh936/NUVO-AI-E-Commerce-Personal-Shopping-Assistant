# NUVO Storefront

The NUVO frontend is a responsive shopping demo built with React loaded from
CDN scripts and served as static files. It connects to the Django API for
accounts, orders, and delivery tracking. The storefront includes product
search and filters, saved items, cart quantity controls, checkout, and the
local Nova shopping assistant.

This is a demo checkout: it does not process real payments. Product edits and
cart contents are saved in the current browser and are not shared across
devices.

## Run locally

### Start both servers

From the project root in PowerShell:

```powershell
.\start-project.ps1
```

This opens the frontend at `http://127.0.0.1:8000/index.html` and the Django
backend at `http://127.0.0.1:8001`. The backend health endpoint is
`http://127.0.0.1:8001/api/health/`.

### Start servers separately

Start the backend using the setup instructions in
[`../backend/README.md`](../backend/README.md). Then start the frontend from
this directory:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/index.html`. The default API base URL is in
`js/config.js`; change it to the deployed API URL before deployment.

## Admin dashboard

Open `http://127.0.0.1:8000/admin.html` and sign in with a Django account that
has `is_admin=true`. The dashboard can view backend orders, update order
statuses, and save delivery coordinates. Product visibility and additions in
the demo admin remain local to that browser.

## Storefront behavior

- Search, filter, sort, and browse the product catalog by category.
- Use `+` and `−` on product cards to change cart quantities. The minus control
  is disabled when the product quantity is zero.
- Save products to the wishlist and manage the cart from the bag panel.
- Register or sign in before checkout. Order creation is handled by the
  backend; email confirmation uses SMTP and SMS uses Twilio when configured.
- The order panel refreshes tracking information every 10 seconds while open.
- Nova recommendations use local catalog matching; they do not call an AI
  service.
- Product imagery includes external Unsplash images. Replace these with
  appropriately licensed product photography before production use.
- Invoices open in a print-friendly view.

## Main files

| File | Purpose |
| --- | --- |
| `index.html` | Storefront shell and script/style loading |
| `admin.html` | Admin dashboard shell |
| `css/style.css` | Shared storefront and admin styles |
| `css/premium.css` | Storefront theme and responsive visual styling |
| `js/catalog.js` | Built-in product catalog |
| `js/app.js` | Storefront, cart, checkout, tracking, and Nova |
| `js/admin.js` | Admin orders and browser-local product controls |
| `js/config.js` | Django API base URL |

## Customize

- Edit catalog content in `js/catalog.js`.
- Adjust the storefront theme in `css/premium.css`; shared and admin styles
  are in `css/style.css`.
- Change local recommendation behavior in `localChatResponse` in `js/app.js`.
