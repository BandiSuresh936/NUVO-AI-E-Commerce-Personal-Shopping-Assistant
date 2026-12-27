from django.core.management import call_command
from django.test import TestCase

import hashlib
import os
from smtplib import SMTPException
from unittest.mock import patch

from django.contrib.auth.hashers import check_password
from django.core import mail
from django.test import override_settings

from .models import Account, Order, Product
from .views import send_order_confirmation_email, send_order_confirmation_sms, send_twilio_sms


class ProductCatalogTests(TestCase):
    def test_seed_loads_both_catalogs_idempotently_and_api_returns_them(self):
        call_command("seed_products", verbosity=0)
        first_count = Product.objects.count()

        call_command("seed_products", verbosity=0)

        self.assertEqual(first_count, 36)
        self.assertEqual(Product.objects.count(), first_count)

        response = self.client.get("/api/products/")
        self.assertEqual(response.status_code, 200)
        products = response.json()
        titles = {product["title"] for product in products}

        self.assertEqual(len(products), 36)
        self.assertIn("Aster Porcelain Dinner Set", titles)
        self.assertIn("AirWave Pro Earbuds", titles)


class OrderTrackingTests(TestCase):
    def setUp(self):
        self.customer = Account.objects.create(
            name="Priya Sharma",
            email="priya@example.com",
            phone="9876543210",
            password_hash="unused",
            token="customer-token",
        )
        self.order = Order.objects.create(
            account=self.customer,
            customer_name=self.customer.name,
            customer_email=self.customer.email,
            customer_phone=self.customer.phone,
            total=1200,
            items=[{"title": "Test item", "price": 1200, "qty": 1}],
        )

    def test_order_creation_sends_sms_and_email_confirmations(self):
        with patch("api.views.send_order_confirmation_email", return_value=True) as send_email, patch(
            "api.views.send_order_confirmation_sms", return_value=True
        ) as send_sms:
            response = self.client.post(
                "/api/orders/",
                {
                    "customer_name": self.customer.name,
                    "customer_email": self.customer.email,
                    "customer_phone": self.customer.phone,
                    "total": 1200,
                    "items": [{"title": "Test item", "price": 1200, "qty": 1}],
                },
                content_type="application/json",
                HTTP_X_AUTH_TOKEN=self.customer.token,
            )

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["success"])
        self.assertTrue(response.json()["sms_sent"])
        self.assertTrue(response.json()["email_sent"])
        send_email.assert_called_once()
        send_sms.assert_called_once()

    def test_order_confirmation_sms_uses_twilio_with_order_details(self):
        with patch("api.views.send_twilio_sms", return_value=True) as send_sms:
            self.assertTrue(send_order_confirmation_sms(self.order))

        send_sms.assert_called_once()
        recipient, message = send_sms.call_args.args
        self.assertEqual(recipient, self.order.customer_phone)
        self.assertIn(f"order #{self.order.id}", message.lower())
        self.assertIn(f"INR {self.order.total}", message)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        EMAIL_HOST="smtp.example.com",
        DEFAULT_FROM_EMAIL="orders@example.com",
    )
    def test_order_confirmation_email_contains_order_details(self):
        self.assertTrue(send_order_confirmation_email(self.order))

        self.assertEqual(len(mail.outbox), 1)
        sent_email = mail.outbox[0]
        self.assertEqual(sent_email.to, [self.customer.email])
        self.assertIn("order confirmation", sent_email.subject.lower())
        self.assertIn(f"#{self.order.id}", sent_email.subject)
        self.assertIn(f"Total: ₹{self.order.total}", sent_email.body)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        EMAIL_HOST="smtp.example.com",
        DEFAULT_FROM_EMAIL="orders@example.com",
    )
    def test_smtp_failure_does_not_raise_from_order_confirmation_sender(self):
        with patch("api.views.send_mail", side_effect=SMTPException("SMTP unavailable")):
            self.assertFalse(send_order_confirmation_email(self.order))

    def test_admin_can_update_order_location_and_invalid_coordinates_are_rejected(self):
        admin = Account.objects.create(
            name="Admin",
            email="admin@example.com",
            phone="9876543211",
            password_hash="unused",
            token="admin-token",
            is_admin=True,
        )
        response = self.client.post(
            f"/api/orders/{self.order.id}/location/",
            {"latitude": 12.9716, "longitude": 77.5946},
            content_type="application/json",
            HTTP_X_AUTH_TOKEN=admin.token,
        )

        self.assertEqual(response.status_code, 200)
        self.order.refresh_from_db()
        self.assertEqual(self.order.latitude, 12.9716)
        self.assertEqual(self.order.longitude, 77.5946)

        response = self.client.post(
            f"/api/orders/{self.order.id}/location/",
            {"latitude": 91, "longitude": 181},
            content_type="application/json",
            HTTP_X_AUTH_TOKEN=admin.token,
        )
        self.assertEqual(response.status_code, 400)

    def test_customer_cannot_update_another_customers_order_location(self):
        other_customer = Account.objects.create(
            name="Other Customer",
            email="other@example.com",
            phone="9876543212",
            password_hash="unused",
            token="other-token",
        )
        response = self.client.post(
            f"/api/orders/{self.order.id}/location/",
            {"latitude": 12.9716, "longitude": 77.5946},
            content_type="application/json",
            HTTP_X_AUTH_TOKEN=other_customer.token,
        )

        self.assertEqual(response.status_code, 404)


class AccountAuthenticationTests(TestCase):
    def test_registration_hashes_password_and_login_returns_api_token(self):
        response = self.client.post(
            "/api/auth/",
            {
                "action": "register",
                "name": "New Customer",
                "email": "new@example.com",
                "phone": "9876543210",
                "password": "a-strong-password",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        account = Account.objects.get(email="new@example.com")
        self.assertTrue(check_password("a-strong-password", account.password_hash))
        self.assertNotEqual(account.password_hash, "a-strong-password")

        response = self.client.post(
            "/api/auth/",
            {"action": "login", "email": account.email, "password": "a-strong-password"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["token"])

    def test_legacy_password_hash_upgrades_after_successful_login(self):
        legacy_hash = hashlib.sha256(b"old-password").hexdigest()
        account = Account.objects.create(
            name="Legacy Customer",
            email="legacy@example.com",
            phone="9876543210",
            password_hash=legacy_hash,
            token="legacy-token",
        )

        response = self.client.post(
            "/api/auth/",
            {"action": "login", "email": account.email, "password": "old-password"},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        account.refresh_from_db()
        self.assertTrue(check_password("old-password", account.password_hash))


class SmsConfigurationTests(TestCase):
    def test_sms_fails_explicitly_when_twilio_environment_is_missing(self):
        with patch.dict(os.environ, {}, clear=True), patch("api.views.urlopen") as send_request:
            self.assertFalse(send_twilio_sms("9876543210", "Test message"))
        send_request.assert_not_called()

    def test_sms_rejects_invalid_recipient_before_calling_provider(self):
        configuration = {
            "TWILIO_ACCOUNT_SID": "test-sid",
            "TWILIO_AUTH_TOKEN": "test-token",
            "TWILIO_FROM_NUMBER": "+15005550006",
        }
        with patch.dict(os.environ, configuration, clear=True), patch("api.views.urlopen") as send_request:
            self.assertFalse(send_twilio_sms("123", "Test message"))
        send_request.assert_not_called()
