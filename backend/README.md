# NUVO Backend

This folder contains the Django REST-style backend for the NUVO shopping assistant.
It provides authentication, product management, order creation, order tracking,
SMTP email and Twilio SMS order confirmations, and optional Twilio SMS
notifications when order statuses change.

## Requirements

- Python 3.10 or newer
- PowerShell on Windows
- SQLite (default) or MySQL 8.0 or newer

## Setup on Windows

Open PowerShell in this `backend` folder:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_products
```

If PowerShell blocks script execution, run this once in the current terminal:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
```

## Start the server

```powershell
python manage.py runserver 127.0.0.1:8001
```

The API is available at:

```text
http://127.0.0.1:8001/api/
```

Quick health check:

```powershell
Invoke-RestMethod http://127.0.0.1:8001/api/health/
```

Expected response:

```json
{"status":"ok","service":"nuvo-api"}
```

## Database configuration

The default configuration uses the SQLite database at `backend/db.sqlite3`.
To use MySQL instead, set these environment variables before starting Django:

```powershell
$env:DB_ENGINE = "mysql"
$env:DB_NAME = "nuvo"
$env:DB_USER = "root"
$env:DB_PASSWORD = "your-password"
$env:DB_HOST = "127.0.0.1"
$env:DB_PORT = "3306"
```

Create the database and apply migrations:

```powershell
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS nuvo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
python manage.py migrate
```

Useful application settings:

```powershell
$env:DJANGO_DEBUG = "1"
$env:DJANGO_SECRET_KEY = "replace-this-in-production"
$env:DJANGO_ALLOWED_HOSTS = "localhost,127.0.0.1"
```

## Authentication

Register a customer:

```powershell
$body = @{ action="register"; name="Priya Sharma"; email="priya@example.com"; phone="9876543210"; password="demo-password" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8001/api/auth/ -ContentType "application/json" -Body $body
```

Login uses the same endpoint with `action=login` (or without an action):

```json
{
	"action": "login",
	"email": "priya@example.com",
	"password": "demo-password"
}
```

The response contains a token. Send it with authenticated requests using:

```text
X-Auth-Token: <token>
```

There is no public admin registration endpoint. To create an admin, register an
account and set `is_admin` to `true` in the database or Django shell:

```powershell
python manage.py shell
```

```python
from api.models import Account
Account.objects.filter(email="admin@example.com").update(is_admin=True)
```

## API endpoints

All endpoints are under `/api/`.

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health/` | Public | Check that the API is running |
| POST | `/auth/` | Public | Register or login |
| GET | `/products/` | Public | List active products |
| POST | `/products/` | Admin | Create a product |
| PATCH | `/products/<id>/` | Admin | Update a product |
| GET | `/orders/` | Login | List own orders; admins see all orders |
| POST | `/orders/` | Login | Create an order |
| GET | `/orders/<id>/` | Login | View order status and location |
| PATCH | `/orders/<id>/` | Login/Admin | Cancel or update order status |
| POST | `/orders/<id>/location/` | Owner or admin | Save delivery latitude and longitude |

## Common request examples

List products:

```powershell
Invoke-RestMethod http://127.0.0.1:8001/api/products/
```

Create an order with the login token:

```powershell
$headers = @{ "X-Auth-Token" = "<token>" }
$body = @{
	customer_name = "Priya Sharma"
	customer_email = "priya@example.com"
	customer_phone = "9876543210"
	total = 3499
	payment_method = "card"
	delivery_address = "221B Residency Road, Bengaluru"
	items = @(@{ id = 1; title = "AirWave Pro Earbuds"; quantity = 1; price = 3499 })
} | ConvertTo-Json -Depth 5
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8001/api/orders/ -Headers $headers -ContentType "application/json" -Body $body
```

Update an order status as an admin:

```powershell
$headers = @{ "X-Auth-Token" = "<admin-token>" }
$body = @{ status = "shipped" } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri http://127.0.0.1:8001/api/orders/1/ -Headers $headers -ContentType "application/json" -Body $body
```

Customer accounts can cancel orders only while the status is `placed` or
`processing`. Admins can set `placed`, `processing`, `shipped`, `out_for_delivery`,
`delivered`, or `cancelled`.

## Order confirmation notifications

Order placement attempts to send an email and an SMS to the addresses and mobile
number provided at checkout. Configure SMTP before starting Django:

```powershell
$env:SMTP_HOST = "smtp.example.com"
$env:SMTP_PORT = "587"
$env:SMTP_USER = "your-smtp-username"
$env:SMTP_PASSWORD = "your-smtp-password"
$env:SMTP_FROM_EMAIL = "orders@example.com"
$env:SMTP_USE_TLS = "1"
$env:SMTP_USE_SSL = "0"
```

Use your email provider's SMTP host, port, and credentials. For SSL-only SMTP,
set `SMTP_USE_TLS` to `0` and `SMTP_USE_SSL` to `1`.
Settings can also be loaded from `backend/.env`; do not commit that file or
share its credentials.

```powershell
$env:TWILIO_ACCOUNT_SID = "your-account-sid"
$env:TWILIO_AUTH_TOKEN = "your-auth-token"
$env:TWILIO_FROM_NUMBER = "+10000000000"
```

Twilio sends the mobile SMS confirmation and can also send order status updates.
Without Twilio credentials, email can still be sent. Without SMTP configuration,
SMS can still be sent. The order is created even if either notification fails;
the API response reports each result separately and failures are logged.
Acceptance is not a handset delivery receipt; check the Twilio message logs for
the final delivery status. Verify
that the sender is SMS-capable, the destination number is in E.164 format, and
the Twilio account has permission to send to that destination (trial accounts
may require recipient verification). Provider rejection details are written to
the Django server log.

## Order tracking and admin

Run the frontend from `../frontend` and point `frontend/js/config.js` at this API.
Customers must sign in before checkout. The `admin.html` dashboard uses a Django
account with `is_admin=true` to view backend orders, update order status, and save
delivery latitude/longitude. The customer order panel refreshes coordinates every
10 seconds and links to the latest location on a map. Coordinates are only as
current as the values an administrator submits; automatic driver GPS requires a
separate delivery-device integration.

## Development notes

- Run `python manage.py migrate` after pulling migration changes.
- Run `python manage.py seed_products` to load the full catalog, including kitchenware.
- Run `python manage.py check` and `python manage.py test` before deployment.
- Set `DJANGO_DEBUG=0` and provide a unique, long `DJANGO_SECRET_KEY` in production.
- Production mode enables HTTPS redirect and secure cookies by default. If TLS
  terminates at a trusted reverse proxy, configure proxy HTTPS detection
  carefully and set `SECURE_SSL_REDIRECT=0` only when the proxy already enforces
  HTTPS. HSTS is enabled in production; serve the entire site over HTTPS before
  deploying.
- The current API enables permissive CORS (`*`) for local frontend development;
  restrict this before deploying publicly.
- Passwords use Django's configured password hasher. Existing SHA-256 demo hashes
  are upgraded after the account's next successful login.
