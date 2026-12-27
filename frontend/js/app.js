const { useState, useEffect, useRef, useMemo } = React;

/* ---------------- catalog ---------------- */
const PRODUCTS = window.NUVO_PRODUCTS;
const PRODUCTS_KEY = "nuvo_products_v1";
const BRAND = "NUVO";
const ASSISTANT_NAME = "Nova";
const API_BASE = String(window.NUVO_API_BASE || "http://127.0.0.1:8001/api").replace(/\/+$/, "");
if (!Array.isArray(PRODUCTS)) throw new Error("The NUVO product catalog is unavailable.");

async function apiRequest(path, { token, ...options } = {}) {
  const headers = { "Content-Type": "application/json", ...options.headers };
  if (token) headers["X-Auth-Token"] = token;
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let data = {};
  try {
    data = await response.json();
  } catch (error) {
    throw new Error(`The server returned an invalid response (${response.status}).`);
  }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function normalizeLocalProduct(record) {
  const title = String(record.title || "");
  const existing = PRODUCTS.find(product => String(product.id) === String(record.id))
    || PRODUCTS.find(product => product.title.toLowerCase() === title.toLowerCase());
  const category = String(record.category || existing?.category || "Other");
  const description = String(record.desc || record.description || existing?.desc || "");
  const categoryIcon = {
    Electronics: "headphones",
    Fashion: "shirt",
    "Home & Living": "lamp",
    Accessories: "wallet",
  };
  const categoryHue = { Electronics: 212, Fashion: 350, "Home & Living": 28, Accessories: 32 };
  return {
    ...existing,
    ...record,
    id: record.id ?? existing?.id ?? `local-${Date.now()}`,
    title,
    category,
    price: Number(record.price ?? existing?.price ?? 0),
    mrp: record.mrp ?? existing?.mrp ?? null,
    rating: Number(record.rating ?? existing?.rating ?? 0),
    ratingCount: Number(record.ratingCount ?? existing?.ratingCount ?? 0),
    tagline: String(record.tagline || existing?.tagline || description),
    desc: description,
    icon: record.icon || existing?.icon || categoryIcon[category] || "board",
    hue: Number(record.hue || existing?.hue || categoryHue[category] || 32),
    image: record.image || existing?.image || "",
    is_active: record.is_active !== false,
  };
}

function loadLocalProducts() {
  try {
    const saved = JSON.parse(localStorage.getItem(PRODUCTS_KEY) || "[]");
    if (!Array.isArray(saved)) return PRODUCTS.filter(product => product.is_active !== false);
    const baseProducts = PRODUCTS.map(product => {
      const savedProduct = saved.find(candidate => String(candidate.id) === String(product.id));
      return savedProduct ? normalizeLocalProduct({ ...product, ...savedProduct }) : product;
    });
    const addedProducts = saved
      .filter(product => !PRODUCTS.some(candidate => String(candidate.id) === String(product.id)))
      .map(normalizeLocalProduct);
    return [...baseProducts, ...addedProducts].filter(product => product.is_active !== false);
  } catch (error) {
    console.error("Could not load local product changes:", error);
    return PRODUCTS.filter(product => product.is_active !== false);
  }
}

function readStoredArray(key, fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    return Array.isArray(saved) ? saved : fallback;
  } catch (error) {
    console.error(`Could not load ${key}:`, error);
    return fallback;
  }
}

function formatINR(n) {
  return "\u20B9" + Number(n).toLocaleString("en-IN");
}

function CursorFollower() {
  const cursorRef = useRef(null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const cursor = cursorRef.current;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let animationFrame = 0;
    let visible = false;

    function animate() {
      currentX += (targetX - currentX) * 0.24;
      currentY += (targetY - currentY) * 0.24;
      cursor.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;

      if (Math.abs(targetX - currentX) > 0.1 || Math.abs(targetY - currentY) > 0.1) {
        animationFrame = window.requestAnimationFrame(animate);
      } else {
        currentX = targetX;
        currentY = targetY;
        cursor.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
        animationFrame = 0;
      }
    }

    function handlePointerMove(event) {
      targetX = event.clientX;
      targetY = event.clientY;

      if (!visible) {
        currentX = targetX;
        currentY = targetY;
        cursor.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
        cursor.classList.add("is-visible");
        visible = true;
      }

      if (!animationFrame) animationFrame = window.requestAnimationFrame(animate);
    }

    function handlePointerLeave() {
      cursor.classList.remove("is-visible");
      cursor.classList.remove("is-pressed");
      visible = false;
    }

    function handlePointerDown() {
      cursor.classList.add("is-pressed");
    }

    function handlePointerUp() {
      cursor.classList.remove("is-pressed");
    }

    document.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("pointerup", handlePointerUp);
    document.addEventListener("pointercancel", handlePointerUp);
    document.documentElement.addEventListener("pointerleave", handlePointerLeave);

    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("pointercancel", handlePointerUp);
      document.documentElement.removeEventListener("pointerleave", handlePointerLeave);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, []);

  return <div ref={cursorRef} className="cursor-trail" aria-hidden="true"><span /></div>;
}

/* ---------------- icons ---------------- */
const ICONS = {
  headphones: (<React.Fragment><path d="M8 26a16 16 0 0 1 32 0" /><rect x="5" y="26" width="8" height="12" rx="3" /><rect x="35" y="26" width="8" height="12" rx="3" /></React.Fragment>),
  band: (<React.Fragment><rect x="14" y="10" width="20" height="28" rx="6" /><rect x="19" y="16" width="10" height="16" rx="2" /><path d="M14 14H8M14 34H8M34 14h6M34 34h6" /></React.Fragment>),
  speaker: (<React.Fragment><rect x="10" y="8" width="28" height="32" rx="8" /><circle cx="24" cy="27" r="8" /><circle cx="24" cy="27" r="3" /><circle cx="30" cy="14" r="1.6" fill="currentColor" stroke="none" /></React.Fragment>),
  charger: (<React.Fragment><rect x="14" y="18" width="20" height="14" rx="3" /><path d="M20 18v-6M28 18v-6M24 32v8" /><path d="M18 38h12" /></React.Fragment>),
  keyboard: (<React.Fragment><rect x="6" y="16" width="36" height="20" rx="4" /><path d="M12 24h2M18 24h2M24 24h2M30 24h2M36 24h2M14 30h20" /></React.Fragment>),
  headband: (<React.Fragment><path d="M8 24a16 16 0 0 1 32 0" /><rect x="4" y="22" width="10" height="16" rx="5" /><rect x="34" y="22" width="10" height="16" rx="5" /></React.Fragment>),
  jacket: (<React.Fragment><path d="M18 8h12l3 5-6 4v23H21V17l-6-4z" /><path d="M18 8l-9 6 4 6 5-4" /><path d="M30 8l9 6-4 6-5-4" /></React.Fragment>),
  tee: (<React.Fragment><path d="M16 10l8-3 8 3 7 6-5 6-4-3v22H18V19l-4 3-5-6z" /></React.Fragment>),
  shirt: (<React.Fragment><path d="M14 10h8l2 4 2-4h8l6 6-4 5-4-3v20H16V18l-4 3-4-5z" /><path d="M24 14v8" /></React.Fragment>),
  pants: (<React.Fragment><path d="M14 8h20l1 12 3 20h-8l-2-18-2 18h-8l3-20z" /></React.Fragment>),
  sweater: (<React.Fragment><path d="M14 14l4-5h12l4 5 6 4-4 6-4-2v21H16V17l-4 2-4-6z" /><path d="M19 10a5 5 0 0 0 10 0" /></React.Fragment>),
  shoe: (<React.Fragment><path d="M6 32c0-4 3-6 7-7l9-4c2-1 4-1 6 0l10 5c3 1 5 3 5 6v3H6z" /><path d="M13 21v8M22 19v10M30 19v10" /></React.Fragment>),
  lamp: (<React.Fragment><path d="M24 6l10 14H14z" /><path d="M24 20v14" /><ellipse cx="24" cy="38" rx="9" ry="3" /></React.Fragment>),
  board: (<React.Fragment><rect x="8" y="10" width="32" height="26" rx="6" /><circle cx="34" cy="16" r="2" fill="currentColor" stroke="none" /></React.Fragment>),
  candle: (<React.Fragment><rect x="17" y="16" width="14" height="24" rx="3" /><path d="M24 16c-2-3-2-5 0-8 2 3 2 5 0 8z" /><path d="M21 22h6M21 28h6" /></React.Fragment>),
  blanket: (<React.Fragment><rect x="8" y="14" width="32" height="22" rx="4" /><path d="M8 20c4-3 8 3 12 0s8 3 12 0 8 3 8 0" /><path d="M8 27c4-3 8 3 12 0s8 3 12 0 8 3 8 0" /></React.Fragment>),
  mug: (<React.Fragment><rect x="10" y="14" width="20" height="22" rx="4" /><path d="M30 20h4a5 5 0 0 1 0 10h-4" /><path d="M15 8c0 2 2 2 2 4M22 8c0 2 2 2 2 4" /></React.Fragment>),
  basket: (<React.Fragment><path d="M10 20h28l-3 18H13z" /><path d="M10 20l4-8h20l4 8" /><path d="M16 24v10M24 24v10M32 24v10" /></React.Fragment>),
  wallet: (<React.Fragment><rect x="7" y="14" width="34" height="22" rx="4" /><path d="M7 22h34" /><rect x="28" y="24" width="9" height="7" rx="1.5" /></React.Fragment>),
  watch: (<React.Fragment><circle cx="24" cy="24" r="10" /><path d="M24 18v6l4 3" /><path d="M19 8h10l-2 6h-6zM19 40h10l-2-6h-6z" /></React.Fragment>),
  sunglasses: (<React.Fragment><circle cx="15" cy="24" r="8" /><circle cx="33" cy="24" r="8" /><path d="M23 22h2M7 20l-3-2M41 20l3-2" /></React.Fragment>),
  tote: (<React.Fragment><path d="M10 18h28l-2 22H12z" /><path d="M17 18v-4a7 7 0 0 1 14 0v4" /></React.Fragment>),
  earring: (<React.Fragment><circle cx="24" cy="20" r="10" /><path d="M24 30v8" /><circle cx="24" cy="41" r="2.4" fill="currentColor" stroke="none" /></React.Fragment>),
  belt: (<React.Fragment><rect x="6" y="20" width="36" height="8" rx="3" /><rect x="19" y="16" width="10" height="16" rx="2" /><circle cx="24" cy="24" r="1.6" fill="currentColor" stroke="none" /></React.Fragment>),
};

function ProductIcon({ icon, className }) {
  const common = { className, viewBox: "0 0 48 48", fill: "none", stroke: "currentColor", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round" };
  return <svg {...common}>{ICONS[icon] || ICONS.headphones}</svg>;
}
const PRODUCT_IMAGES = {
  headphones: "https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=900&q=82",
  band: "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=82",
  speaker: "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=82",
  charger: "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=900&q=82",
  keyboard: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=82",
  headband: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=82",
  jacket: "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=82",
  tee: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=82",
  shirt: "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=900&q=82",
  pants: "https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=900&q=82",
  sweater: "https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=900&q=82",
  shoe: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=82",
  lamp: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=82",
  board: "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=900&q=82",
  candle: "https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=900&q=82",
  blanket: "https://images.unsplash.com/photo-1580301762395-21ce84d00bc6?auto=format&fit=crop&w=900&q=82",
  mug: "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=900&q=82",
  basket: "https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=82",
  wallet: "https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=900&q=82",
  watch: "https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=900&q=82",
  sunglasses: "https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=900&q=82",
  tote: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=82",
  earring: "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=900&q=82",
  belt: "https://images.unsplash.com/photo-1624222247344-550fb60583dc?auto=format&fit=crop&w=900&q=82",
};

function ProductMedia({ product, className, decorative = false }) {
  return (
    <div className={className} style={mediaStyle(product)} aria-hidden={decorative || undefined}>
      <ProductIcon icon={product.icon} />
      <img
        className="product-image"
        src={product.image || PRODUCT_IMAGES[product.icon]}
        alt={decorative ? "" : product.title}
        loading="lazy"
        onError={event => { event.currentTarget.style.display = "none"; }}
      />
    </div>
  );
}

const HUE_ACCENTS = {
  Electronics: [18, 30],
  Fashion: [350, 340],
  "Home & Living": [28, 20],
  Accessories: [30, 20],
};

function mediaStyle(product) {
  const h = product.hue || 32;
  return { background: `linear-gradient(150deg, hsl(${h} 55% 46%), hsl(${(h + 35) % 360} 55% 34%))` };
}

/* ---------------- App ---------------- */
function App() {
  const [products, setProducts] = useState(loadLocalProducts);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [sortBy, setSortBy] = useState("relevance");
  const [accountOpen, setAccountOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [authUser, setAuthUser] = useState(() => {
    try {
      const saved = window.localStorage.getItem("nuvo_customer_session_v1");
      const user = saved ? JSON.parse(saved) : null;
      return user?.token ? user : null;
    } catch (e) {
      return null;
    }
  });
  const [wishlist, setWishlist] = useState(() => {
    try {
      const saved = window.localStorage.getItem("nuvo_wishlist_v1");
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [cart, setCart] = useState([]);
  const cartRef = useRef([]);
  const [selectedId, setSelectedId] = useState(null);
  const [modalQty, setModalQty] = useState(1);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState(null); // null | shipping | payment | review | done
  const [shipping, setShipping] = useState({ name: "Priya Sharma", email: "priya@example.com", address: "221B Residency Road", city: "Bengaluru", state: "Karnataka", pincode: "560025", phone: "9876543210" });
  const [payment, setPayment] = useState({ name: "Priya Sharma", number: "4111 1111 1111 1111", expiry: "12/28", cvv: "123" });
  const [orderId, setOrderId] = useState("");
  const [notificationStatusMessage, setNotificationStatusMessage] = useState("");
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [addedFlash, setAddedFlash] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [upiId, setUpiId] = useState("priya@okhdfc");
  const [priceFilter, setPriceFilter] = useState("all");
  const [minRating, setMinRating] = useState(0);

  const [orders, setOrders] = useState(() => readStoredArray("nuvo_orders_v1", []));
  const [trackingError, setTrackingError] = useState("");
  const [notifications, setNotifications] = useState(() => {
    const saved = readStoredArray("nuvo_notifs_v1", []);
    return saved.length ? saved : [
      { id: "welcome", text: "Welcome to NUVO! Enjoy free delivery on orders over ₹2,000.", time: "Just now", read: false }
    ];
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);

  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { role: "assistant", content: `Hi, I'm ${ASSISTANT_NAME} 👋 Tell me what you're shopping for — a budget, an occasion, or a product name — and I'll find it and can add it to your cart.` }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatSolved, setChatSolved] = useState(false);
  const [toast, setToast] = useState(null);
  const chatBodyRef = useRef(null);
  const accountOrders = authUser
    ? orders.filter(order => order.customer_email === authUser.email || order.shipping?.email === authUser.email)
    : [];

  useEffect(() => { cartRef.current = cart; }, [cart]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    try { window.localStorage.setItem("nuvo_wishlist_v1", JSON.stringify(wishlist)); } catch (e) { /* ignore */ }
  }, [wishlist]);

  useEffect(() => {
    if (!authUser) return;
    try { window.localStorage.setItem("nuvo_customer_session_v1", JSON.stringify(authUser)); } catch (e) { /* ignore */ }
  }, [authUser]);

  // restore cart from localStorage (per-viewer convenience only)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("nuvo_cart_v1");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch (e) { /* ignore */ }
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem("nuvo_cart_v1", JSON.stringify(cart)); } catch (e) { /* ignore */ }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem("nuvo_orders_v1", JSON.stringify(orders));
      window.localStorage.setItem("nuvo_notifs_v1", JSON.stringify(notifications));
    } catch (error) {
      console.error("Could not save local order data:", error);
    }
  }, [orders, notifications]);

  useEffect(() => {
    if (!authUser?.token) {
      setOrders([]);
      return undefined;
    }
    let active = true;
    const refreshOrders = async () => {
      try {
        const serverOrders = await apiRequest("/orders/", { token: authUser.token });
        if (active) setOrders(serverOrders);
      } catch (error) {
        if (active) setTrackingError(`Could not load orders: ${error.message}`);
      }
    };
    refreshOrders();
    return () => { active = false; };
  }, [authUser?.token]);

  useEffect(() => {
    if (!ordersOpen || !authUser?.token) return undefined;
    let active = true;
    const refreshTracking = async () => {
      try {
        const serverOrders = await apiRequest("/orders/", { token: authUser.token });
        if (active) {
          setOrders(serverOrders);
          setTrackingError("");
        }
      } catch (error) {
        if (active) setTrackingError(`Tracking refresh failed: ${error.message}`);
      }
    };
    refreshTracking();
    const intervalId = window.setInterval(refreshTracking, 10000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [ordersOpen, authUser?.token]);

  useEffect(() => {
    function syncLocalData(event) {
      if (event.key === PRODUCTS_KEY) setProducts(loadLocalProducts());
      if (event.key === "nuvo_orders_v1") setOrders(readStoredArray("nuvo_orders_v1", []));
      if (event.key === "nuvo_notifs_v1") setNotifications(readStoredArray("nuvo_notifs_v1", []));
    }
    window.addEventListener("storage", syncLocalData);
    return () => window.removeEventListener("storage", syncLocalData);
  }, []);

  useEffect(() => {
    if (chatBodyRef.current) chatBodyRef.current.scrollTop = chatBodyRef.current.scrollHeight;
  }, [chatMessages, chatOpen]);

  const filtered = useMemo(() => {
    let list = products.filter(p => activeCategory === "All" || p.category === activeCategory);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(p => p.title.toLowerCase().includes(q) || p.tagline.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
    }
    if (priceFilter === "under1000") list = list.filter(p => p.price < 1000);
    if (priceFilter === "1000to3000") list = list.filter(p => p.price >= 1000 && p.price <= 3000);
    if (priceFilter === "over3000") list = list.filter(p => p.price > 3000);
    if (minRating > 0) list = list.filter(p => p.rating >= minRating);
    if (sortBy === "price-low") list = [...list].sort((a, b) => a.price - b.price);
    if (sortBy === "price-high") list = [...list].sort((a, b) => b.price - a.price);
    if (sortBy === "rating") list = [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [products, query, activeCategory, sortBy, priceFilter, minRating]);

  const featuredProducts = useMemo(() => {
    return products.filter(product => product.rating >= 4.5).slice(0, 3);
  }, [products]);

  const categories = useMemo(() => ["All", ...new Set(products.map(product => product.category))], [products]);
  const wishlistProducts = products.filter(product => wishlist.includes(product.id));

  const toggleWishlist = (productId) => {
    setWishlist(prev => prev.includes(productId) ? prev.filter(id => id !== productId) : [...prev, productId]);
  };

  const cartDetailed = cart.map(c => ({ ...c, product: products.find(p => p.id === c.id) })).filter(c => c.product);
  const cartCount = cart.reduce((s, c) => s + c.qty, 0);
  const cartTotal = cartDetailed.reduce((s, c) => s + c.product.price * c.qty, 0);
  const freeShippingThreshold = 2000;
  const shippingFee = cartTotal > freeShippingThreshold || cartTotal === 0 ? 0 : 79;
  const shippingProgress = Math.min(cartTotal / (freeShippingThreshold + 1) * 100, 100);
  const amountForFreeShipping = Math.max(freeShippingThreshold + 1 - cartTotal, 0);
  const grandTotal = cartTotal + shippingFee;

  function addToCart(id, qty) {
    qty = qty || 1;
    setCart(prev => {
      const idx = prev.findIndex(c => c.id === id);
      let next;
      if (idx >= 0) next = prev.map((c, i) => i === idx ? { ...c, qty: c.qty + qty } : c);
      else next = [...prev, { id, qty }];
      cartRef.current = next;
      return next;
    });
    setAddedFlash(id);
    window.setTimeout(() => setAddedFlash(f => f === id ? null : f), 1000);
  }
  function updateQty(id, qty) {
    setCart(prev => {
      let next;
      if (qty <= 0) next = prev.filter(c => c.id !== id);
      else next = prev.map(c => c.id === id ? { ...c, qty } : c);
      cartRef.current = next;
      return next;
    });
  }
  function removeFromCart(id) { updateQty(id, 0); }

  function openProduct(id) { setSelectedId(id); setModalQty(1); }
  const selectedProduct = selectedId ? products.find(p => p.id === selectedId) : null;

  async function handleAccountSubmit(event) {
    event.preventDefault();
    const email = authForm.email.trim().toLowerCase();
    const name = authForm.name.trim();
    const phone = authForm.phone.trim();
    const password = authForm.password;
    if (!email || !password || (authMode === "register" && (!name || !phone))) {
      setToast({ type: "error", text: "Please complete the required details." });
      return;
    }

    try {
      const result = await apiRequest("/auth/", {
        method: "POST",
        body: JSON.stringify({ action: authMode, name, email, phone, password }),
      });
      const user = { ...result.user, token: result.token };
      setAuthUser(user);
      setShipping(prev => ({
        ...prev,
        name: user.name || "",
        email: user.email || "",
        phone: user.phone || "",
      }));
      setAuthForm({ name: "", email: "", phone: "", password: "" });
      setAccountOpen(false);
      setToast({ type: "success", text: authMode === "login" ? "Signed in." : "Account created." });
    } catch (error) {
      setToast({ type: "error", text: error.message || "Could not sign in." });
    }
  }

  function handleLogout() {
    setAuthUser(null);
    localStorage.removeItem("nuvo_customer_session_v1");
    setAccountOpen(false);
    setToast({ type: "success", text: "You have been signed out." });
  }

  function startCheckout() {
    setCartOpen(false);
    if (!authUser?.token) {
      setAccountOpen(true);
      setToast({ type: "error", text: "Sign in or create an account before placing an order." });
      return;
    }
    setCheckoutStep("shipping");
  }
  function paymentLabel(method) {
    if (method === "upi") return "UPI (" + upiId + ")";
    if (method === "netbanking") return "Net Banking";
    if (method === "cod") return "Cash on Delivery";
    return "Card ending " + (payment.number ? payment.number.replace(/\s/g, "").slice(-4) : "----");
  }
  async function placeOrder() {
    if (isPlacingOrder) return;
    const customerEmail = (shipping.email || "").trim();
    const customerPhone = (shipping.phone || "").trim();
    const customerName = (shipping.name || "").trim();
    if (!customerName || !customerEmail || !customerPhone || !shipping.address || !shipping.city || !shipping.pincode) {
      setToast({ type: "error", text: "Please complete the shipping details before placing the order." });
      setCheckoutStep("shipping");
      return;
    }

    setIsPlacingOrder(true);
    try {
      const result = await apiRequest("/orders/", {
        method: "POST",
        token: authUser.token,
        body: JSON.stringify({
          customer_name: customerName,
          customer_email: customerEmail,
          customer_phone: customerPhone,
          total: grandTotal,
          payment_method: paymentMethod,
          delivery_address: [shipping.address, shipping.city, shipping.state, shipping.pincode].filter(Boolean).join(", "),
          items: cartDetailed.map(c => ({ id: c.product.id, title: c.product.title, price: c.product.price, qty: c.qty })),
        }),
      });
      const createdId = String(result.order_id);
      const order = {
        id: createdId,
        date: new Date().toISOString(),
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        delivery_address: [shipping.address, shipping.city, shipping.state, shipping.pincode].filter(Boolean).join(", "),
        items: cartDetailed.map(c => ({ id: c.product.id, title: c.product.title, price: c.product.price, qty: c.qty })),
        total: grandTotal,
        payment_method: paymentMethod,
        paymentLabel: paymentLabel(paymentMethod),
        shipping: { ...shipping },
        status: result.status,
        latitude: null,
        longitude: null,
      };
      setOrderId(createdId);
      const notificationMessage = [
        result.sms_sent ? "SMS confirmation sent." : "SMS confirmation failed; check Twilio configuration and logs.",
        result.email_sent ? "Email confirmation sent." : "Email confirmation failed; check SMTP configuration and logs.",
      ].join(" ");
      setNotificationStatusMessage(notificationMessage);
      setToast({
        type: result.sms_sent && result.email_sent ? "success" : "error",
        text: notificationMessage,
      });
      setOrders(prev => [order, ...prev]);
      setNotifications(prev => [
        { id: "notif-" + createdId, text: `Order ${createdId} confirmed — ${formatINR(grandTotal)}.`, time: "Just now", read: false },
        ...prev,
      ].slice(0, 30));
      setCart([]);
      cartRef.current = [];
      setCheckoutStep("done");
    } catch (error) {
      setToast({ type: "error", text: `Order could not be placed: ${error.message}` });
    } finally {
      setIsPlacingOrder(false);
    }
  }
  function closeCheckout() {
    setCheckoutStep(null);
  }
  function markNotificationsRead() {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  }
  function downloadInvoice(order) {
    if (!order) return;
    const invoiceShipping = order.shipping || {
      name: order.customer_name || "",
      address: order.delivery_address || "",
      phone: order.customer_phone || "",
    };
    const rows = order.items.map(it =>
      `<tr><td>${it.title}</td><td style="text-align:center">${it.qty}</td><td style="text-align:right">${formatINR(it.price)}</td><td style="text-align:right">${formatINR(it.price * it.qty)}</td></tr>`
    ).join("");
    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Invoice ${order.id}</title><style>
      body{font-family:Arial,sans-serif;color:#1C1A22;padding:40px;max-width:640px;margin:0 auto;}
      h1{font-family:Georgia,serif;font-size:26px;margin:0 0 4px;}
      .muted{color:#6B6759;font-size:13px;}
      table{width:100%;border-collapse:collapse;margin-top:24px;}
      th,td{padding:8px 6px;border-bottom:1px solid #ddd;font-size:14px;text-align:left;}
      th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6B6759;}
      .grand td{border:none;border-top:2px solid #1C1A22;font-weight:700;font-size:16px;padding-top:10px;}
      .brand{font-family:Georgia,serif;font-size:22px;font-weight:700;}
      .brand em{color:#B5792A;font-style:normal;}
      @media print{.no-print{display:none;}}
      </style></head><body>
      <div class="brand">NUVO<em>.</em></div>
      <h1>Invoice</h1>
      <p class="muted">Order ${order.id} &middot; ${new Date(order.date || order.created_at).toLocaleString("en-IN")}</p>
      <p class="muted">Billed to: ${invoiceShipping.name}, ${invoiceShipping.address}, ${invoiceShipping.city || ""}, ${invoiceShipping.state || ""} ${invoiceShipping.pincode || ""} &middot; ${invoiceShipping.phone}</p>
      <p class="muted">Payment method: ${order.paymentLabel}</p>
      <table><thead><tr><th>Item</th><th style="text-align:center">Qty</th><th style="text-align:right">Price</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <table style="margin-top:2px">
      <tr><td colspan="2"></td><td style="text-align:right;border:none">Subtotal</td><td style="text-align:right;border:none">${formatINR(order.subtotal)}</td></tr>
      <tr><td colspan="2"></td><td style="text-align:right;border:none">Shipping</td><td style="text-align:right;border:none">${order.shippingFee === 0 ? "Free" : formatINR(order.shippingFee)}</td></tr>
      <tr class="grand"><td colspan="2"></td><td style="text-align:right">Total</td><td style="text-align:right">${formatINR(order.total)}</td></tr>
      </table>
      <p class="muted" style="margin-top:30px">This is a demo invoice — no real payment was processed.</p>
      <button class="no-print" onclick="window.print()" style="margin-top:14px;padding:10px 18px;border-radius:999px;border:1px solid #1C1A22;background:#1C1A22;color:#fff;cursor:pointer;">Print / Save as PDF</button>
      </body></html>`;
    const w = window.open("", "_blank");
    if (!w) {
      setToast({ type: "error", text: "Allow pop-ups to print or save your invoice." });
      return;
    }
    w.document.write(html);
    w.document.close();
  }

  /* ---------------- AI chat ---------------- */
  function localChatResponse(text) {
    const normalized = text.toLowerCase();
    const currentCart = cartRef.current;
    const cartItems = currentCart.map(item => {
      const product = products.find(candidate => candidate.id === item.id);
      return product ? `${product.title} x ${item.qty}` : null;
    }).filter(Boolean);

    if (normalized.includes("cart")) {
      if (!cartItems.length) return "Your cart is empty. Tell me what you are shopping for and I will suggest something.";
      const total = currentCart.reduce((sum, item) => {
        const product = products.find(candidate => candidate.id === item.id);
        return sum + (product ? product.price * item.qty : 0);
      }, 0);
      return `Your cart has ${cartItems.join(", ")}. The current total is ${formatINR(total)}.`;
    }

    const budgetMatch = normalized.match(/(?:under|below|less than)\s*(?:₹|rs\.?\s*)?(\d[\d,]*)/);
    const budget = budgetMatch ? Number(budgetMatch[1].replace(/,/g, "")) : null;
    let matches = products.filter(product => {
      const words = normalized.split(/\s+/).filter(word => word.length > 2);
      return words.some(word => product.title.toLowerCase().includes(word) || product.tagline.toLowerCase().includes(word) || product.category.toLowerCase().includes(word));
    });
    if (normalized.includes("hosting") || normalized.includes("dinner") || normalized.includes("party") || normalized.includes("table")) matches = products.filter(product => /Dinnerware|Serveware|Dining/i.test(product.category));
    if (normalized.includes("tea") || normalized.includes("coffee") || normalized.includes("breakfast")) matches = products.filter(product => /Mug|Pitcher|Tray|Napkin|Dinnerware/i.test(product.title));
    if (normalized.includes("cook") || normalized.includes("pan") || normalized.includes("stovetop")) matches = products.filter(product => product.category === "Cookware");
    if (normalized.includes("gift")) matches = products.filter(product => !budget || product.price <= budget).sort((a, b) => b.rating - a.rating);
    if (budget) matches = matches.filter(product => product.price <= budget);
    matches = matches.slice(0, 3);

    if (!matches.length) return "I could not find an exact match. Try a category, product name, or budget such as 'electronics under 2000'.";

    if (/\b(add|buy|purchase|get)\b/.test(normalized)) {
      const product = matches[0];
      const existing = currentCart.find(item => item.id === product.id);
      const next = existing
        ? currentCart.map(item => item.id === product.id ? { ...item, qty: item.qty + 1 } : item)
        : [...currentCart, { id: product.id, qty: 1 }];
      cartRef.current = next;
      setCart(next);
      return `Added ${product.title} to your cart for ${formatINR(product.price)}.`;
    }

    return `Here are some good matches: ${matches.map(product => `${product.title} (${formatINR(product.price)})`).join(", ")}. Tell me if you want me to add one.`;
  }

  function sendChat(text) {
    const trimmed = (text || "").trim();
    if (!trimmed) return;
    const response = localChatResponse(trimmed);
    setChatInput("");
    setChatMessages(messages => [
      ...messages,
      { role: "user", content: trimmed },
      { role: "assistant", content: response },
    ]);
  }

  const suggestions = ["Dinnerware under ₹2000", "Elegant tea set", "Cookware for cozy hosting", "What's in my cart?"];
  const categoryHighlights = [
    { name: "Dinnerware", label: "Everyday table" },
    { name: "Cookware", label: "Daily rituals" },
    { name: "Serveware", label: "Gather round" },
    { name: "Kitchen Essentials", label: "Home pantry" },
  ].map(category => ({
    ...category,
    product: products.find(product => product.category === category.name),
  }));
  const heroProduct = products.find(product => product.category === "Dinnerware") || products[0];

  return (
    <React.Fragment>
      <CursorFollower />
      <header className="site-header">
        <div className="utility-bar">
          <div className="utility-inner">
            <p><span className="utility-spark">✦</span> Complimentary delivery on orders over ₹2,000</p>
            <div className="utility-actions">
              <button type="button" onClick={() => authUser ? setOrdersOpen(true) : setAccountOpen(true)}>Track your order</button>
              <span className="utility-sep" aria-hidden="true"></span>
              <button type="button" onClick={() => { setChatSolved(false); setChatOpen(true); }}>Help &amp; support</button>
            </div>
          </div>
        </div>
        <div className="header-inner">
          <button className="logo" type="button" onClick={() => { setQuery(""); setActiveCategory("All"); window.scrollTo({ top: 0, behavior: "smooth" }); }} aria-label="NUVO home">{BRAND}<em>.</em></button>
          <form className="search-box" role="search" onSubmit={event => { event.preventDefault(); document.getElementById("catalog-top")?.scrollIntoView({ behavior: "smooth" }); }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
            <input aria-label="Search products" placeholder="Search pieces, categories and more" value={query} onChange={e => setQuery(e.target.value)} />
            {query && <button className="search-clear" type="button" onClick={() => setQuery("")} aria-label="Clear search">×</button>}
          </form>
          <div className="header-actions">
            <button className="header-action" onClick={() => setAccountOpen(true)} aria-label="Account">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>
              <span>{authUser ? "Account" : "Sign in"}</span>
            </button>
            <button className="header-action wishlist-btn" onClick={() => setWishlistOpen(true)} aria-label={`Saved items, ${wishlist.length} items`}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill={wishlist.length ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8"><path d="M12 21s-7.5-4.4-9.5-8.8C1.1 9.7 2.7 5 7 5c2.2 0 3.2 1.3 4 2.5.8-1.2 1.8-2.5 4-2.5 4.3 0 5.9 4.7 4.5 7.2C19.5 16.6 12 21 12 21z"/></svg>
              <span>Saved</span>
              {wishlist.length > 0 && <span className="badge">{wishlist.length}</span>}
            </button>
            <div style={{position:"relative"}}>
              <button className="header-action" onClick={() => { setNotifOpen(o => !o); if (!notifOpen) markNotificationsRead(); }} aria-label="Notifications">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M7 10a5 5 0 0 1 10 0v4l2 4H5l2-4z"/><path d="M10.5 21a1.8 1.8 0 0 0 3 0"/></svg>
                <span>Alerts</span>
                {notifications.some(n => !n.read) && <span className="badge">{notifications.filter(n => !n.read).length}</span>}
              </button>
              {notifOpen && (
                <React.Fragment>
                  <div style={{position:"fixed", inset:0, zIndex:69}} onClick={() => setNotifOpen(false)}></div>
                  <div className="notif-dropdown">
                    <div className="notif-head">Notifications</div>
                    {notifications.length === 0 ? (
                      <div className="notif-empty">No notifications yet</div>
                    ) : notifications.map(n => (
                      <div key={n.id} className="notif-item">
                        <div>{n.text}</div>
                        <div className="notif-time">{n.time}</div>
                      </div>
                    ))}
                  </div>
                </React.Fragment>
              )}
            </div>
            <button className="header-action cart-action" onClick={() => setCartOpen(true)} aria-label={`Shopping bag, ${cartCount} items`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 8h14l1 13H4L5 8z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>
              <span>Bag</span>
              {cartCount > 0 && <span className="badge">{cartCount}</span>}
            </button>
          </div>
        </div>
        <div className="category-row">
          {categories.map(c => (
            <button key={c} className={"chip" + (activeCategory === c ? " active" : "")} onClick={() => setActiveCategory(c)}>{c}</button>
          ))}
        </div>
      </header>

      {accountOpen && (
        <div onClick={() => setAccountOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(17, 16, 20, 0.38)", zIndex: 120, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div onClick={e => e.stopPropagation()} style={{ width: "100%", maxWidth: 420, background: "#fff", border: "1px solid rgba(24,27,31,0.08)", borderRadius: 20, boxShadow: "0 22px 60px rgba(17,16,20,0.18)", padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <div>
                <div style={{ fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: "#6c7077" }}>{authUser ? "My account" : "NUVO account"}</div>
                <h3 style={{ margin: "8px 0 0", fontSize: 28, fontFamily: "Fraunces, Georgia, serif" }}>{authUser ? (authUser.name || "Customer") : (authMode === "login" ? "Welcome back" : "Create account")}</h3>
              </div>
              <button type="button" onClick={() => setAccountOpen(false)} className="icon-btn" aria-label="Close account dialog">×</button>
            </div>

            {authUser ? (
              <div>
                <div style={{ display: "grid", gap: 10, marginBottom: 18 }}>
                  <div style={{ padding: "12px 14px", background: "#f6f3ee", borderRadius: 12 }}>
                    <div style={{ fontSize: 12, color: "#6c7077", textTransform: "uppercase", letterSpacing: "0.06em" }}>Name</div>
                    <div style={{ marginTop: 6, fontWeight: 700 }}>{authUser.name || "Customer"}</div>
                  </div>
                  <div style={{ padding: "12px 14px", background: "#f6f3ee", borderRadius: 12 }}>
                    <div style={{ fontSize: 12, color: "#6c7077", textTransform: "uppercase", letterSpacing: "0.06em" }}>Email</div>
                    <div style={{ marginTop: 6, fontWeight: 700 }}>{authUser.email || "—"}</div>
                  </div>
                  <div style={{ padding: "12px 14px", background: "#f6f3ee", borderRadius: 12 }}>
                    <div style={{ fontSize: 12, color: "#6c7077", textTransform: "uppercase", letterSpacing: "0.06em" }}>Phone</div>
                    <div style={{ marginTop: 6, fontWeight: 700 }}>{authUser.phone || "—"}</div>
                  </div>
                </div>

                <div style={{ marginBottom: 18 }}>
                  <div style={{ fontSize: 12, color: "#6c7077", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Recent orders</div>
                  {accountOrders.length === 0 ? (
                    <div style={{ padding: 12, background: "#f6f3ee", borderRadius: 12, color: "#5f636b" }}>No orders yet.</div>
                  ) : (
                    <div style={{ display: "grid", gap: 8 }}>
                      {accountOrders.slice(0, 3).map(order => (
                        <div key={order.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "10px 12px", background: "#f6f3ee", borderRadius: 12 }}>
                          <div>
                            <div style={{ fontWeight: 700 }}>#{order.id}</div>
                            <div style={{ fontSize: 12, color: "#5f636b" }}>{order.status || "placed"}</div>
                          </div>
                          <div style={{ textAlign: "right", fontWeight: 700 }}>
                            {Number(order.total || 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button type="button" onClick={handleLogout} style={{ width: "100%", border: "none", borderRadius: 12, background: "#171b20", color: "#fff", fontWeight: 700, padding: "12px 16px", fontSize: 15, cursor: "pointer" }}>Log out</button>
              </div>
            ) : (
              <React.Fragment>
                <p style={{fontSize:12.5, color:"#6c7077", margin:"0 0 14px"}}>Sign in to your NUVO account to place and track orders.</p>
                <div style={{ display: "flex", gap: 8, background: "#f6f3ee", borderRadius: 999, padding: 6, marginBottom: 18 }}>
                  <button type="button" onClick={() => setAuthMode("login")} style={{ flex: 1, border: "none", borderRadius: 999, background: authMode === "login" ? "#171b20" : "transparent", color: authMode === "login" ? "#fff" : "#3a3f46", fontWeight: 700, padding: "10px 12px" }}>Login</button>
                  <button type="button" onClick={() => setAuthMode("register")} style={{ flex: 1, border: "none", borderRadius: 999, background: authMode === "register" ? "#171b20" : "transparent", color: authMode === "register" ? "#fff" : "#3a3f46", fontWeight: 700, padding: "10px 12px" }}>Register</button>
                </div>
                <form onSubmit={handleAccountSubmit}>
                  {authMode === "register" && (
                    <div style={{ marginBottom: 12 }}>
                      <label style={{ display: "block", fontSize: 12.5, color: "#5f636b", marginBottom: 6 }}>Full name</label>
                      <input value={authForm.name} onChange={e => setAuthForm(f => ({ ...f, name: e.target.value }))} placeholder="Priya Sharma" style={{ width: "100%", border: "1px solid rgba(24,27,31,0.12)", borderRadius: 12, padding: "12px 14px", fontSize: 14 }} required />
                    </div>
                  )}
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: "block", fontSize: 12.5, color: "#5f636b", marginBottom: 6 }}>Email</label>
                    <input type="email" value={authForm.email} onChange={e => setAuthForm(f => ({ ...f, email: e.target.value }))} placeholder="you@example.com" style={{ width: "100%", border: "1px solid rgba(24,27,31,0.12)", borderRadius: 12, padding: "12px 14px", fontSize: 14 }} required />
                  </div>
                  {authMode === "register" && (
                    <div style={{ marginBottom: 12 }}>
                      <label style={{ display: "block", fontSize: 12.5, color: "#5f636b", marginBottom: 6 }}>Phone</label>
                      <input value={authForm.phone} onChange={e => setAuthForm(f => ({ ...f, phone: e.target.value }))} placeholder="9876543210" style={{ width: "100%", border: "1px solid rgba(24,27,31,0.12)", borderRadius: 12, padding: "12px 14px", fontSize: 14 }} required />
                    </div>
                  )}
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: "block", fontSize: 12.5, color: "#5f636b", marginBottom: 6 }}>Password</label>
                    <input type="password" value={authForm.password} onChange={e => setAuthForm(f => ({ ...f, password: e.target.value }))} autoComplete={authMode === "login" ? "current-password" : "new-password"} style={{ width: "100%", border: "1px solid rgba(24,27,31,0.12)", borderRadius: 12, padding: "12px 14px", fontSize: 14 }} required />
                  </div>
                  <button type="submit" style={{ width: "100%", border: "none", borderRadius: 12, background: "#171b20", color: "#fff", fontWeight: 700, padding: "12px 16px", fontSize: 15, cursor: "pointer" }}>{authMode === "login" ? "Sign in" : "Create account"}</button>
                </form>
              </React.Fragment>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className={"app-toast " + toast.type} role="status" aria-live="polite">
          <span className="app-toast-badge" />
          <span>{toast.text}</span>
        </div>
      )}

      <div className="wrap">
        {!query && activeCategory === "All" && (
          <section className="hero">
            <div>
              <div className="promo-badges">
                <span>THE NUVO EDIT · NEW SEASON</span>
              </div>
              <h1>Make space<br />for the <em>everyday.</em></h1>
              <p>Considered pieces for the little rituals that make a house feel like yours.</p>
              <div className="hero-actions">
                <button className="btn accent" onClick={() => { setActiveCategory("All"); document.getElementById("catalog-top")?.scrollIntoView({behavior:"smooth"}); }}>Explore the collection <span aria-hidden="true">↗</span></button>
                <button className="btn ghost" onClick={() => { setChatSolved(false); setChatOpen(true); }}>Find your favourites</button>
              </div>
            </div>
            <div className="hero-panel">
              {heroProduct && <ProductMedia product={heroProduct} className="hero-panel-media" />}
              <div className="hero-panel-copy">
                <span className="hero-kicker">A HOME, A LITTLE MORE YOU</span>
                <h2>Everyday, made extraordinary.</h2>
                <p>Pieces to gather around, reach for, and keep close.</p>
                <button className="hero-link" onClick={() => setActiveCategory("Dinnerware")}>Discover the edit <span aria-hidden="true">→</span></button>
              </div>
              <span className="hero-index">01 / THE HOME EDIT</span>
            </div>
          </section>
        )}

        {!query && activeCategory === "All" && (
          <section className="service-strip" aria-label="Shopping benefits">
            <div className="service-item">
              <span className="service-icon" aria-hidden="true">✦</span>
              <div><strong>Thoughtfully selected</strong><span>Pieces you'll reach for every day</span></div>
            </div>
            <div className="service-item">
              <span className="service-icon" aria-hidden="true">⌁</span>
              <div><strong>Easy, reliable delivery</strong><span>Updates from order to doorstep</span></div>
            </div>
            <div className="service-item">
              <span className="service-icon" aria-hidden="true">♡</span>
              <div><strong>A little help, whenever</strong><span>Ask Nova to find your next favourite</span></div>
            </div>
          </section>
        )}

        {!query && activeCategory === "All" && (
          <section className="category-showcase">
            <div className="section-head home-section-head">
              <div><span className="section-eyebrow">FIND YOUR SOMETHING</span><h2>Shop by category</h2></div>
              <button className="text-link" onClick={() => document.getElementById("catalog-top")?.scrollIntoView({behavior:"smooth"})}>View all pieces <span aria-hidden="true">→</span></button>
            </div>
            <div className="smart-categories">
              {categoryHighlights.map(category => (
                <button key={category.name} className="smart-card" onClick={() => setActiveCategory(category.name)}>
                  {category.product && <ProductMedia product={category.product} className="smart-card-media" decorative />}
                  <div className="smart-card-copy">
                    <span>{category.label}</span>
                    <h3>{category.name}</h3>
                    <span className="category-arrow" aria-hidden="true">↗</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {!query && activeCategory === "All" && (
          <section className="featured-edit">
            <div className="section-head home-section-head">
              <div><span className="section-eyebrow">A FEW GOOD THINGS</span><h2>Considered favourites</h2></div>
              <button className="text-link" onClick={() => { setMinRating(4.5); document.getElementById("catalog-top")?.scrollIntoView({behavior:"smooth"}); }}>Shop best rated <span aria-hidden="true">→</span></button>
            </div>
            <div className="feature-strip">
              {featuredProducts.map(product => (
                <div key={product.id} className="feature-card">
                  <div className="feature-thumb" style={mediaStyle(product)}>
                    <ProductMedia product={product} className="feature-thumb-image" />
                  </div>
                  <div className="feature-copy">
                    <span>{product.category}</span>
                    <h4>{product.title}</h4>
                    <div className="feature-meta">
                      <strong>{formatINR(product.price)}</strong>
                      <button onClick={() => addToCart(product.id, 1)}>Add to bag <span aria-hidden="true">+</span></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="catalog-layout">
          <aside className="filter-sidebar">
            <div className="filter-block">
              <h4>Price</h4>
              {[["all","All prices"],["under1000","Under ₹1,000"],["1000to3000","₹1,000 – ₹3,000"],["over3000","Over ₹3,000"]].map(([val,label]) => (
                <button key={val} className={"filter-opt" + (priceFilter === val ? " active" : "")} onClick={() => setPriceFilter(val)}>{label}</button>
              ))}
            </div>
            <div className="filter-block">
              <h4>Customer rating</h4>
              {[[0,"All ratings"],[4.5,"4.5★ & up"],[4,"4★ & up"],[3.5,"3.5★ & up"]].map(([val,label]) => (
                <button key={label} className={"filter-opt" + (minRating === val ? " active" : "")} onClick={() => setMinRating(val)}>{label}</button>
              ))}
            </div>
          </aside>
          <div className="catalog-main">
            <div id="catalog-top" className="section-head">
              <h2>{activeCategory === "All" ? "All products" : activeCategory}</h2>
              <div style={{display:"flex", alignItems:"center", gap:12}}>
                <span className="result-count">{filtered.length} items</span>
                <select className="sort" value={sortBy} onChange={e => setSortBy(e.target.value)}>
                  <option value="relevance">Sort: Relevance</option>
                  <option value="price-low">Price: Low to High</option>
                  <option value="price-high">Price: High to Low</option>
                  <option value="rating">Top Rated</option>
                </select>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="empty-state">
                <h3>No products match that search</h3>
                <p>Try a different keyword, or ask {ASSISTANT_NAME} for a recommendation instead.</p>
              </div>
            ) : (
              <div className="grid">
                {filtered.map(p => {
                  const offPct = p.mrp ? Math.round((1 - p.price / p.mrp) * 100) : 0;
                  const cartItem = cart.find(item => item.id === p.id);
                  return (
                  <div className="card" key={p.id}>
                    <div className="card-media" onClick={() => openProduct(p.id)}>
                      <div className="badge-row">
                        {offPct > 0 && <span className="prod-badge off">{offPct}% OFF</span>}
                        {p.rating >= 4.6 && <span className="prod-badge best">Bestseller</span>}
                      </div>
                      <button
                        className={"wishlist-toggle" + (wishlist.includes(p.id) ? " active" : "")}
                        onClick={(event) => { event.stopPropagation(); toggleWishlist(p.id); }}
                        aria-label={wishlist.includes(p.id) ? "Remove from wishlist" : "Add to wishlist"}
                      >
                        <svg viewBox="0 0 24 24" fill={wishlist.includes(p.id) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 21s-7.5-4.4-9.5-8.8C1.1 9.7 2.7 5 7 5c2.2 0 3.2 1.3 4 2.5.8-1.2 1.8-2.5 4-2.5 4.3 0 5.9 4.7 4.5 7.2C19.5 16.6 12 21 12 21z"/></svg>
                      </button>
                      <ProductMedia product={p} className="card-media-image" />
                    </div>
                    <div className="card-body">
                      <span className="card-cat">{p.category}</span>
                      <button type="button" className="card-title" onClick={() => openProduct(p.id)}>{p.title}</button>
                      {p.ratingCount > 0 ? (
                        <span className="card-rating">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.9L5.7 21l1.7-7L2 9.2l7.1-.6z"/></svg>
                          {p.rating.toFixed(1)} <span style={{opacity:0.65}}>({p.ratingCount})</span>
                        </span>
                      ) : <span className="card-rating">New arrival</span>}
                      <div className="card-foot">
                        <span className="price">{formatINR(p.price)}</span>
                        <div className="product-quantity" role="group" aria-label={`${p.title} quantity`}>
                          <button
                            type="button"
                            disabled={!cartItem}
                            onClick={() => updateQty(p.id, cartItem.qty - 1)}
                            aria-label={`Decrease ${p.title} quantity`}
                          >−</button>
                          <span aria-live="polite">{cartItem?.qty || 0}</span>
                          <button
                            type="button"
                            onClick={() => addToCart(p.id, 1)}
                            aria-label={`Increase ${p.title} quantity`}
                          >+</button>
                        </div>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {!query && activeCategory === "All" && (
        <div className="wrap" style={{paddingBottom: 28}}>
          <div className="section-head" style={{paddingLeft: 0, paddingRight: 0}}>
            <div><span className="section-eyebrow">THE NUVO PROMISE</span><h2>Good things, thoughtfully done.</h2></div>
          </div>
          <div className="feature-strip">
            <div className="feature-card">
              <div className="feature-thumb" style={{background: "linear-gradient(135deg,#1d2127,#4d5870)", width: 88, height: 88}}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{position: "absolute", inset: "28% 28%"}}><path d="M12 3v18M3 12h18" /></svg>
              </div>
              <div className="feature-copy">
                <span>Curated</span>
                <h4>Thoughtful by nature</h4>
                <div className="feature-meta"><strong>Pieces for the everyday</strong></div>
              </div>
            </div>
            <div className="feature-card">
              <div className="feature-thumb" style={{background: "linear-gradient(135deg,#2e4736,#80a78b)", width: 88, height: 88}}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{position: "absolute", inset: "28% 28%"}}><path d="M5 13l4 4L19 3" /></svg>
              </div>
              <div className="feature-copy">
                <span>Considered</span>
                <h4>Simple from the start</h4>
                <div className="feature-meta"><strong>Clear, easy checkout</strong></div>
              </div>
            </div>
            <div className="feature-card">
              <div className="feature-thumb" style={{background: "linear-gradient(135deg,#493529,#d59d5d)", width: 88, height: 88}}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{position: "absolute", inset: "28% 28%"}}><path d="M12 2l7 4v6c0 5-3.5 9.5-7 12-3.5-2.5-7-7-7-12V6l7-4z" /></svg>
              </div>
              <div className="feature-copy">
                <span>Here to help</span>
                <h4>Find your next favourite</h4>
                <div className="feature-meta"><strong>Ask Nova for a little guidance</strong></div>
              </div>
            </div>
          </div>
        </div>
      )}

      <footer className="site-footer">
        <div className="footer-grid">
          <div>
            <h5>NUVO</h5>
            <p>Curated crockery, cookware and everyday kitchen essentials for a slower, warmer way to host.</p>
          </div>
          <div>
            <h5>Shop</h5>
            {categories.filter(c => c !== "All").map(c => <a key={c} onClick={() => setActiveCategory(c)} style={{cursor:"pointer"}}>{c}</a>)}
          </div>
          <div>
            <h5>Customer care</h5>
            <a onClick={() => orders.length && setOrdersOpen(true)} style={{cursor:"pointer"}}>Track your order</a>
            <a onClick={() => setChatOpen(true)} style={{cursor:"pointer"}}>Chat with {ASSISTANT_NAME}</a>
            <a>Returns &amp; refunds</a>
            <a>Shipping info</a>
          </div>
          <div>
            <h5>Company</h5>
            <a>About us</a>
            <a>Careers</a>
            <a>Privacy policy</a>
          </div>
        </div>
        <div className="footer-bottom">© 2026 NUVO — a personal shopping assistant project.</div>
      </footer>

      {/* -------- product modal -------- */}
      {selectedProduct && (
        <div className="overlay center" onClick={() => setSelectedId(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <ProductMedia product={selectedProduct} className="modal-media" />
            <div className="modal-body">
              <button className="close-btn modal-close" onClick={() => setSelectedId(null)} aria-label="Close">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
              <div className="modal-cat">{selectedProduct.category}</div>
              <h2 className="modal-title">{selectedProduct.title}</h2>
              <div className="modal-price-row">
                <div className="modal-price">
                  {formatINR(selectedProduct.price)}
                  {selectedProduct.mrp && <span style={{color:"var(--ink-soft)", fontWeight:400, fontSize:15, textDecoration:"line-through", marginLeft:8}}>{formatINR(selectedProduct.mrp)}</span>}
                </div>
                <button
                  className={"wishlist-toggle modal-wishlist" + (wishlist.includes(selectedProduct.id) ? " active" : "")}
                  onClick={() => toggleWishlist(selectedProduct.id)}
                  aria-label={wishlist.includes(selectedProduct.id) ? "Remove from wishlist" : "Add to wishlist"}
                >
                  <svg viewBox="0 0 24 24" fill={wishlist.includes(selectedProduct.id) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 21s-7.5-4.4-9.5-8.8C1.1 9.7 2.7 5 7 5c2.2 0 3.2 1.3 4 2.5.8-1.2 1.8-2.5 4-2.5 4.3 0 5.9 4.7 4.5 7.2C19.5 16.6 12 21 12 21z"/></svg>
                </button>
              </div>
              <span className="card-rating" style={{marginBottom:14, display:"inline-flex"}}>
                {selectedProduct.ratingCount > 0 && <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.9L5.7 21l1.7-7L2 9.2l7.1-.6z"/></svg>}
                {selectedProduct.ratingCount > 0
                  ? <React.Fragment>{selectedProduct.rating.toFixed(1)} · {selectedProduct.ratingCount} ratings</React.Fragment>
                  : "New arrival"}
              </span>
              <p className="modal-desc">{selectedProduct.desc}</p>
              <div className="qty-select">
                <button type="button" className="qty-btn" aria-label="Decrease quantity" onClick={() => setModalQty(q => Math.max(1, q - 1))}>−</button>
                <span className="qty-val">{modalQty}</span>
                <button type="button" className="qty-btn" aria-label="Increase quantity" onClick={() => setModalQty(q => q + 1)}>+</button>
              </div>
              <button className="btn accent block" onClick={() => { addToCart(selectedProduct.id, modalQty); setSelectedId(null); }}>Add to cart · {formatINR(selectedProduct.price * modalQty)}</button>
            </div>
          </div>
        </div>
      )}

      {/* -------- cart drawer -------- */}
      {cartOpen && (
        <div className="overlay" onClick={() => setCartOpen(false)}>
          <div className="panel" onClick={e => e.stopPropagation()}>
            <div className="panel-head">
              <h3>Your cart ({cartCount})</h3>
              <button className="close-btn" onClick={() => setCartOpen(false)} aria-label="Close cart">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
            </div>
            <div className="panel-body">
              {cartDetailed.length === 0 ? (
                <div className="empty-state" style={{padding:"30px 0"}}>
                  <h3>Your cart is empty</h3>
                  <p>Add something you like, or ask {ASSISTANT_NAME} for a suggestion.</p>
                  <button className="btn accent" type="button" onClick={() => { setCartOpen(false); document.getElementById("catalog-top")?.scrollIntoView({ behavior: "smooth" }); }}>Browse products</button>
                </div>
              ) : (
                <React.Fragment>
                  <div className="cart-shipping-card">
                    <div className="cart-shipping-copy">
                      <span className="cart-shipping-icon" aria-hidden="true">✦</span>
                      <strong>{shippingFee === 0 ? "Free delivery unlocked" : `Add ${formatINR(amountForFreeShipping)} more for free delivery`}</strong>
                    </div>
                    <div
                      className="cart-shipping-track"
                      role="progressbar"
                      aria-label="Progress towards free delivery"
                      aria-valuemin="0"
                      aria-valuemax={freeShippingThreshold + 1}
                      aria-valuenow={Math.min(cartTotal, freeShippingThreshold + 1)}
                    >
                      <span style={{ width: `${shippingProgress}%` }} />
                    </div>
                    <span className="cart-shipping-caption">On orders over {formatINR(freeShippingThreshold)}</span>
                  </div>
                  {cartDetailed.map(c => (
                    <div className="cart-item" key={c.id}>
                      <ProductMedia product={c.product} className="cart-thumb" />
                      <div className="cart-info">
                        <div className="name">{c.product.title}</div>
                        <div className="meta">{formatINR(c.product.price)} each</div>
                        <div className="qty-row">
                          <button type="button" className="qty-btn" aria-label={`Decrease ${c.product.title} quantity`} onClick={() => updateQty(c.id, c.qty - 1)}>−</button>
                          <span className="qty-val">{c.qty}</span>
                          <button type="button" className="qty-btn" aria-label={`Increase ${c.product.title} quantity`} onClick={() => updateQty(c.id, c.qty + 1)}>+</button>
                        </div>
                        <button className="remove-link" onClick={() => removeFromCart(c.id)}>Remove</button>
                      </div>
                      <div className="cart-item-price">{formatINR(c.product.price * c.qty)}</div>
                    </div>
                  ))}
                </React.Fragment>
              )}
            </div>
            {cartDetailed.length > 0 && (
              <div className="panel-foot">
                <div className="summary-row"><span>Subtotal</span><span>{formatINR(cartTotal)}</span></div>
                <div className="summary-row"><span>Shipping</span><span>{shippingFee === 0 ? "Free" : formatINR(shippingFee)}</span></div>
                <div className="summary-row total"><span>Total</span><span>{formatINR(grandTotal)}</span></div>
                <button className="btn accent block" onClick={startCheckout}>Proceed to checkout</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* -------- order history -------- */}
      {ordersOpen && (
        <div className="overlay" onClick={() => setOrdersOpen(false)}>
          <div className="panel" onClick={e => e.stopPropagation()}>
            <div className="panel-head">
              <h3>Your orders</h3>
              <button className="close-btn" onClick={() => setOrdersOpen(false)}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
            </div>
            <div className="panel-body">
              {trackingError && <p role="status" style={{color:"var(--danger)"}}>{trackingError}</p>}
              {orders.length === 0 ? (
                <div className="empty-state" style={{padding:"30px 0"}}><h3>No orders yet</h3></div>
              ) : orders.map(o => (
                <div key={o.id} className="cart-item" style={{alignItems:"flex-start"}}>
                  <div className="cart-info">
                    <div className="name">{o.id}</div>
                    <div className="meta">{new Date(o.date || o.created_at).toLocaleDateString("en-IN")} · {o.items.length} item{o.items.length > 1 ? "s" : ""} · {o.paymentLabel || o.payment_method}</div>
                    <div className="meta">Status: {String(o.status || "placed").replaceAll("_", " ")}</div>
                    {o.latitude !== null && o.latitude !== undefined && o.longitude !== null && o.longitude !== undefined && Number.isFinite(Number(o.latitude)) && Number.isFinite(Number(o.longitude)) ? (
                      <a className="remove-link" style={{color:"var(--accent-2)"}} href={`https://www.google.com/maps?q=${o.latitude},${o.longitude}`} target="_blank" rel="noreferrer">View delivery location</a>
                    ) : (
                      <div className="meta">Delivery location has not been updated yet.</div>
                    )}
                    <button className="remove-link" style={{color:"var(--accent-2)"}} onClick={() => downloadInvoice(o)}>Download invoice</button>
                  </div>
                  <div className="cart-item-price">{formatINR(o.total)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {wishlistOpen && (
        <div className="overlay" onClick={() => setWishlistOpen(false)}>
          <div className="panel" onClick={event => event.stopPropagation()}>
            <div className="panel-head">
              <div><span className="drawer-kicker">YOUR COLLECTION</span><h3>Saved pieces <span className="drawer-count">{wishlistProducts.length}</span></h3></div>
              <button className="close-btn" onClick={() => setWishlistOpen(false)} aria-label="Close saved pieces">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
            </div>
            <div className="panel-body">
              {wishlistProducts.length === 0 ? (
                <div className="empty-state"><h3>Your saved list is waiting</h3><p>Tap the heart on anything you love and it will be here.</p><button className="btn accent" onClick={() => setWishlistOpen(false)}>Explore the collection</button></div>
              ) : wishlistProducts.map(product => (
                <div className="cart-item saved-item" key={product.id}>
                  <ProductMedia product={product} className="cart-thumb" />
                  <div className="cart-info">
                    <div className="name">{product.title}</div>
                    <div className="meta">{product.category}</div>
                    <div className="saved-item-actions">
                      <button className="remove-link" onClick={() => { addToCart(product.id, 1); setWishlistOpen(false); }}>Add to bag</button>
                      <button className="remove-link" onClick={() => toggleWishlist(product.id)}>Remove</button>
                    </div>
                  </div>
                  <div className="cart-item-price">{formatINR(product.price)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* -------- checkout -------- */}
      {checkoutStep && (
        <div className="overlay center" onClick={() => {}}>
          <div className="modal" style={{flexDirection:"column", width:"min(520px,100%)"}} onClick={e => e.stopPropagation()}>
            <div className="panel-head" style={{borderBottom:"none"}}>
              <h3>{checkoutStep === "shipping" ? "Shipping details" : checkoutStep === "payment" ? "Payment" : checkoutStep === "review" ? "Review order" : "Order placed"}</h3>
              <button className="close-btn" onClick={closeCheckout}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
            </div>
            {checkoutStep !== "done" && (
              <div className="steps">
                <div className={"step-dot" + (["shipping","payment","review"].indexOf(checkoutStep) >= 0 ? " done" : "")}></div>
                <div className={"step-dot" + (["payment","review"].indexOf(checkoutStep) >= 0 ? " done" : "")}></div>
                <div className={"step-dot" + (checkoutStep === "review" ? " done" : "")}></div>
              </div>
            )}

            <div className="panel-body" style={{maxHeight:"56vh"}}>
              {checkoutStep === "shipping" && (
                <React.Fragment>
                  <div className="field"><label>Full name</label><input value={shipping.name} onChange={e => setShipping({...shipping, name: e.target.value})} placeholder="Priya Sharma" /></div>
                  <div className="field"><label>Email</label><input type="email" value={shipping.email} onChange={e => setShipping({...shipping, email: e.target.value})} placeholder="priya@example.com" /></div>
                  <div className="field"><label>Address</label><input value={shipping.address} onChange={e => setShipping({...shipping, address: e.target.value})} placeholder="House no, street, area" /></div>
                  <div className="field-row">
                    <div className="field"><label>City</label><input value={shipping.city} onChange={e => setShipping({...shipping, city: e.target.value})} placeholder="Bengaluru" /></div>
                    <div className="field"><label>State</label><input value={shipping.state} onChange={e => setShipping({...shipping, state: e.target.value})} placeholder="Karnataka" /></div>
                  </div>
                  <div className="field-row">
                    <div className="field"><label>PIN code</label><input value={shipping.pincode} onChange={e => setShipping({...shipping, pincode: e.target.value})} placeholder="560001" /></div>
                    <div className="field"><label>Phone</label><input value={shipping.phone} onChange={e => setShipping({...shipping, phone: e.target.value})} placeholder="98xxxxxxxx" /></div>
                  </div>
                </React.Fragment>
              )}

              {checkoutStep === "payment" && (
                <React.Fragment>
                  <p style={{fontSize:12.5, color:"var(--ink-soft)", marginTop:0}}>This is a demo checkout — no real payment gateway is used and no card data is transmitted.</p>
                  <div className="payment-methods">
                    {[["card","Card"],["upi","UPI"],["netbanking","Net Banking"],["cod","Cash on Delivery"]].map(([val,label]) => (
                      <button key={val} className={"pm-opt" + (paymentMethod === val ? " active" : "")} onClick={() => setPaymentMethod(val)}>{label}</button>
                    ))}
                  </div>
                  {paymentMethod === "card" && (
                    <React.Fragment>
                      <div className="field"><label>Name on card</label><input value={payment.name} onChange={e => setPayment({...payment, name: e.target.value})} placeholder="Priya Sharma" /></div>
                      <div className="field"><label>Card number</label><input value={payment.number} onChange={e => setPayment({...payment, number: e.target.value})} placeholder="4111 1111 1111 1111" /></div>
                      <div className="field-row">
                        <div className="field"><label>Expiry</label><input value={payment.expiry} onChange={e => setPayment({...payment, expiry: e.target.value})} placeholder="MM/YY" /></div>
                        <div className="field"><label>CVV</label><input value={payment.cvv} onChange={e => setPayment({...payment, cvv: e.target.value})} placeholder="123" /></div>
                      </div>
                    </React.Fragment>
                  )}
                  {paymentMethod === "upi" && (
                    <div className="field"><label>UPI ID</label><input value={upiId} onChange={e => setUpiId(e.target.value)} placeholder="yourname@bank" /></div>
                  )}
                  {paymentMethod === "netbanking" && (
                    <div className="field"><label>Select bank</label>
                      <select value={payment.name} onChange={e => setPayment({...payment, name: e.target.value})}>
                        <option value="">Choose your bank</option>
                        <option value="HDFC Bank">HDFC Bank</option>
                        <option value="ICICI Bank">ICICI Bank</option>
                        <option value="State Bank of India">State Bank of India</option>
                        <option value="Axis Bank">Axis Bank</option>
                      </select>
                    </div>
                  )}
                  {paymentMethod === "cod" && (
                    <p style={{fontSize:13.5}}>Pay in cash when your order is delivered. A small COD handling fee may apply on some pincodes.</p>
                  )}
                </React.Fragment>
              )}

              {checkoutStep === "review" && (
                <React.Fragment>
                  {cartDetailed.map(c => (
                    <div className="summary-row" key={c.id}><span>{c.product.title} × {c.qty}</span><span>{formatINR(c.product.price * c.qty)}</span></div>
                  ))}
                  <div className="summary-row"><span>Shipping</span><span>{shippingFee === 0 ? "Free" : formatINR(shippingFee)}</span></div>
                  <div className="summary-row total"><span>Total</span><span>{formatINR(grandTotal)}</span></div>
                  <p style={{fontSize:12.5, color:"var(--ink-soft)", marginTop:14}}>Deliver to: {shipping.name}, {shipping.address}, {shipping.city}, {shipping.state} {shipping.pincode}</p>
                  <p style={{fontSize:12.5, color:"var(--ink-soft)"}}>Pay via: {paymentLabel(paymentMethod)}</p>
                </React.Fragment>
              )}

              {checkoutStep === "done" && (
                <div className="confirm-wrap">
                  <div className="confirm-icon">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 13l4 4L19 7"/></svg>
                  </div>
                  <div>Thanks{shipping.name ? ", " + shipping.name.split(" ")[0] : ""}! Your order is confirmed.</div>
                  <div className="order-id">{orderId}</div>
                  <p style={{color:"var(--ink-soft)", fontSize:13.5}}>{notificationStatusMessage || "Order placed successfully."}</p>
                  <button className="btn ghost" onClick={() => downloadInvoice(orders.find(o => String(o.id) === orderId))}>Download invoice</button>
                </div>
              )}
            </div>

            <div className="panel-foot" style={{display:"flex", gap:10}}>
              {checkoutStep === "shipping" && (
                <button className="btn accent block" onClick={() => setCheckoutStep("payment")} disabled={!shipping.name || !shipping.address || !shipping.city || !shipping.pincode}>Continue to payment</button>
              )}
              {checkoutStep === "payment" && (
                <React.Fragment>
                  <button className="btn ghost" onClick={() => setCheckoutStep("shipping")}>Back</button>
                  <button className="btn accent block" onClick={() => setCheckoutStep("review")} disabled={
                    paymentMethod === "card" ? (!payment.name || !payment.number || !payment.expiry || !payment.cvv) :
                    paymentMethod === "upi" ? !upiId :
                    paymentMethod === "netbanking" ? !payment.name :
                    false
                  }>Review order</button>
                </React.Fragment>
              )}
              {checkoutStep === "review" && (
                <React.Fragment>
                  <button className="btn ghost" onClick={() => setCheckoutStep("payment")}>Back</button>
                  <button className="btn accent block" onClick={placeOrder} disabled={isPlacingOrder}>{isPlacingOrder ? "Placing order..." : `Place order · ${formatINR(grandTotal)}`}</button>
                </React.Fragment>
              )}
              {checkoutStep === "done" && (
                <button className="btn accent block" onClick={closeCheckout}>Continue shopping</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* -------- AI chat -------- */}
      {!chatOpen && (
        <button className="fab" onClick={() => { setChatSolved(false); setChatOpen(true); }}>
          <span className="dot"></span>
          Ask {ASSISTANT_NAME}
        </button>
      )}
      {chatOpen && (
        <div className="overlay" onClick={() => setChatOpen(false)}>
          <div className="panel chat-panel" onClick={e => e.stopPropagation()}>
            <div className="panel-head">
              <h3>{ASSISTANT_NAME} · shopping assistant</h3>
              <button className="close-btn" onClick={() => setChatOpen(false)}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
            </div>
            <div className="chat-body" ref={chatBodyRef}>
              {chatMessages.map((m, i) => (
                <div key={i} className={"msg " + m.role}>
                  {m.content}
                </div>
              ))}
            </div>
            {chatMessages.length <= 1 && (
              <div className="chat-suggestions">
                {suggestions.map(s => (
                  <button key={s} className="suggestion-chip" onClick={() => sendChat(s)}>{s}</button>
                ))}
              </div>
            )}
            {chatSolved && <div className="chat-solved">Your help request is marked as solved.</div>}
            <div className="chat-input-row">
              <input
                placeholder={`Message ${ASSISTANT_NAME}…`}
                value={chatInput}
                disabled={chatSolved}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") sendChat(chatInput); }}
              />
              <button className="send-btn" disabled={chatSolved || !chatInput.trim()} onClick={() => sendChat(chatInput)}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
              </button>
            </div>
            <button className="chat-solved-btn" disabled={chatSolved} onClick={() => { setChatSolved(true); setChatMessages(m => [...m, { role: "assistant", content: "Glad I could help. This request is now marked as solved." }]); }}>
              {chatSolved ? "Solved" : "Mark as solved"}
            </button>
          </div>
        </div>
      )}
    </React.Fragment>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
