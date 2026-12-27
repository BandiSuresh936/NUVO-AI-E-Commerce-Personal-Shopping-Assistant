from django.core.management.base import BaseCommand

from api.models import Product


PRODUCTS = [
    ("AirWave Pro Earbuds", "Electronics", 3499, "Active noise cancelling, 30h battery"),
    ("PulseFit Smart Band", "Electronics", 1899, "Heart rate, sleep & 10-day battery"),
    ("Orbit Mini Speaker", "Electronics", 1599, "Pocket-sized, 12h playtime, IPX7"),
    ("SwiftCharge 65W GaN", "Electronics", 1299, "Charges laptop & phone together"),
    ("Keystroke Mechanical Keyboard", "Electronics", 3299, "Hot-swappable, tactile switches"),
    ("Hushtone ANC Headphones", "Electronics", 5499, "Studio comfort, 40h battery"),
    ("Indigo Wash Denim Jacket", "Fashion", 2199, "Classic fit, stonewashed cotton"),
    ("Oversized Cotton Tee", "Fashion", 799, "Heavyweight 220gsm cotton"),
    ("Linen Summer Shirt", "Fashion", 1699, "Breathable pure linen"),
    ("Tapered Fit Chinos", "Fashion", 1499, "Stretch cotton, all-day comfort"),
    ("Merino Blend Sweater", "Fashion", 2599, "Soft merino wool blend"),
    ("TrailRunner Sneakers", "Fashion", 2999, "Lightweight cushioned sole"),
    ("Terra Ceramic Table Lamp", "Home & Living", 1899, "Warm glow, handcrafted base"),
    ("Acacia Cutting Board Set", "Home & Living", 1299, "3-piece solid acacia wood"),
    ("Amber Soy Candle", "Home & Living", 599, "45h burn, sandalwood & amber"),
    ("Cloudknit Throw Blanket", "Home & Living", 1499, "Chunky knit, ultra soft"),
    ("Stoneware Mug Set of 4", "Home & Living", 999, "Reactive glaze, dishwasher safe"),
    ("Woven Seagrass Basket", "Home & Living", 1099, "Handwoven storage, two sizes"),
    ("Heritage Leather Wallet", "Accessories", 1199, "Full-grain leather, slim fit"),
    ("Meridian Minimalist Watch", "Accessories", 3999, "Sapphire glass, 5ATM"),
    ("Horizon Aviator Sunglasses", "Accessories", 1399, "Polarized, UV400 protection"),
    ("Canvas Weekender Tote", "Accessories", 1099, "Heavy canvas, leather trim"),
    ("Luna Silver Hoop Earrings", "Accessories", 899, "925 sterling silver"),
    ("Woven Leather Belt", "Accessories", 999, "Hand-woven, brass buckle"),
    ("Aster Porcelain Dinner Set", "Dinnerware", 3490, "A refined 8-piece dinner set with a soft cream glaze"),
    ("Mira Stoneware Mug Duo", "Dinnerware", 1290, "Hand-thrown mugs with a gentle speckle glaze"),
    ("Hearth Cast Iron Pan", "Cookware", 2590, "Pre-seasoned pan with an oven-safe finish"),
    ("Moss Ceramic Platter", "Serveware", 1890, "Organic silhouette for serving and hosting"),
    ("Oakwood Chopping Board", "Kitchen Essentials", 1490, "Solid oak board with a food-safe finish"),
    ("Solon Tea Pitcher", "Kitchen Essentials", 2190, "Borosilicate glass pitcher with an easy-pour spout"),
    ("Saffron Spice Jar Set", "Kitchen Essentials", 990, "Set of six spice jars with earthy labels"),
    ("Cinder Glass Tumbler Set", "Serveware", 1690, "Four-piece highball tumbler collection"),
    ("Juniper Linen Napkin Set", "Dining", 890, "Soft-weave linen napkins with an easy-care finish"),
    ("Bramble Serving Tray", "Serveware", 1790, "Natural rattan serving tray with brass handles"),
    ("Cove Ceramic Bowl Set", "Dinnerware", 1990, "Stackable bowl set with a hand-glazed finish"),
    ("Ember Oil Pourer", "Kitchen Essentials", 690, "Oil pourer with a brass-tone spout and walnut base"),
]


class Command(BaseCommand):
    help = "Create or update the demo product catalog."

    def handle(self, *args, **options):
        for title, category, price, description in PRODUCTS:
            Product.objects.update_or_create(
                title=title,
                defaults={
                    "category": category,
                    "price": price,
                    "description": description,
                    "is_active": True,
                },
            )
        self.stdout.write(self.style.SUCCESS(f"Seeded {len(PRODUCTS)} products."))
