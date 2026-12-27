const PRODUCT_KEY = "nuvo_products_v1";
const API_BASE = String(window.NUVO_API_BASE || "http://127.0.0.1:8001/api").replace(/\/+$/, "");
const root = document.getElementById("admin-root");
const seedProducts = window.NUVO_PRODUCTS || [];
let orders = [];
let products = loadProducts();
let activeTab = "orders";
let adminToken = sessionStorage.getItem("nuvo_admin_token_v1") || "";
let adminNotice = "";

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

async function loadOrders() {
  orders = await apiRequest("/orders/", { token: adminToken });
  renderDashboard();
}

function renderLogin(error = "") {
  root.innerHTML = `<section class="admin-card admin-login"><h1 class="admin-title">NUVO order control room</h1><p>Sign in with a Django administrator account to manage orders and delivery locations.</p><div id="admin-error" class="admin-error" role="status">${escapeHtml(error)}</div><form id="admin-login-form"><div class="field"><label>Email</label><input name="email" type="email" required></div><div class="field"><label>Password</label><input name="password" type="password" required></div><button class="btn accent">Sign in</button></form></section>`;
  document.getElementById("admin-login-form").onsubmit = async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await apiRequest("/auth/", {
        method: "POST",
        body: JSON.stringify({ action: "login", email: form.email, password: form.password }),
      });
      if (!result.user?.is_admin) throw new Error("This account does not have administrator access.");
      adminToken = result.token;
      sessionStorage.setItem("nuvo_admin_token_v1", adminToken);
      await loadOrders();
    } catch (error) {
      renderLogin(error.message);
    }
  };
}

function readArray(key, fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    return Array.isArray(saved) ? saved : fallback;
  } catch (error) {
    console.error(`Could not load ${key}:`, error);
    return fallback;
  }
}

function loadProducts() {
  const saved = readArray(PRODUCT_KEY, null);
  if (!saved) return seedProducts.map(product => ({ ...product, description: product.desc || "", is_active: true }));
  const seeded = seedProducts.map(product => {
    const stored = saved.find(candidate => String(candidate.id) === String(product.id));
    return {
      ...product,
      ...stored,
      description: stored?.description || stored?.desc || product.desc || "",
      is_active: stored ? stored.is_active !== false : true,
    };
  });
  const additions = saved.filter(product => !seedProducts.some(seed => String(seed.id) === String(product.id)));
  return [...seeded, ...additions];
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>\"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"}[char]));
}

function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`Could not save ${key}:`, error);
    const message = document.getElementById("admin-error");
    if (message) message.textContent = "Could not save changes in this browser.";
    return false;
  }
}

function renderDashboard() {
  if (!adminToken) {
    renderLogin();
    return;
  }
  const counts = status => orders.filter(order => order.status === status).length;
  const categories = [...new Set(seedProducts.map(product => product.category))].sort();
  root.innerHTML = `<section class="admin-shell"><div class="admin-top"><div><h1 class="admin-title">NUVO order control room</h1><p>Orders and delivery coordinates are stored by the Django backend. Product edits remain local to this browser.</p></div><div><a class="btn ghost" href="index.html">Storefront</a> <button class="btn ghost" id="admin-logout">Sign out</button></div></div><div id="admin-error" class="admin-error" role="status">${escapeHtml(adminNotice)}</div><div class="admin-grid"><div class="metric"><strong>${orders.length}</strong><span>Total orders</span></div><div class="metric"><strong>${counts("placed")}</strong><span>New orders</span></div><div class="metric"><strong>${counts("processing")}</strong><span>Processing</span></div><div class="metric"><strong>${counts("out_for_delivery")}</strong><span>Out for delivery</span></div></div><div class="admin-tabs"><button class="admin-tab ${activeTab === "orders" ? "active" : ""}" data-tab="orders">Orders</button><button class="admin-tab ${activeTab === "products" ? "active" : ""}" data-tab="products">Products</button></div>${activeTab === "orders" ? ordersView() : productsView(categories)}</section>`;
  document.getElementById("admin-logout").onclick = () => {
    adminToken = "";
    sessionStorage.removeItem("nuvo_admin_token_v1");
    renderLogin();
  };
  document.querySelectorAll(".admin-tab").forEach(tab => tab.onclick = () => {
    activeTab = tab.dataset.tab;
    renderDashboard();
  });
  document.querySelectorAll(".status-select").forEach(select => select.onchange = async event => {
    const orderId = event.target.dataset.id;
    try {
      const result = await apiRequest(`/orders/${orderId}/`, {
        method: "PATCH",
        token: adminToken,
        body: JSON.stringify({ status: event.target.value }),
      });
      adminNotice = result.sms_sent ? "Order status updated; Twilio accepted the SMS request." : "Order status updated, but SMS sending failed. Check Twilio configuration/logs.";
      await loadOrders();
    } catch (error) {
      adminNotice = `Could not update order: ${error.message}`;
      renderDashboard();
    }
  });
  document.querySelectorAll(".location-save").forEach(button => button.onclick = async event => {
    const orderId = event.currentTarget.dataset.id;
    const latitude = document.querySelector(`[name="latitude-${orderId}"]`).value;
    const longitude = document.querySelector(`[name="longitude-${orderId}"]`).value;
    try {
      await apiRequest(`/orders/${orderId}/location/`, {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({ latitude, longitude }),
      });
      adminNotice = `Delivery location updated for order #${orderId}.`;
      await loadOrders();
    } catch (error) {
      adminNotice = `Could not update delivery location: ${error.message}`;
      renderDashboard();
    }
  });
  const productForm = document.getElementById("product-form");
  if (productForm) productForm.onsubmit = event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(productForm));
    const product = {
      id: `local-${Date.now()}`,
      title: form.title.trim(),
      category: form.category,
      price: Number(form.price),
      description: form.description.trim(),
      image: form.image.trim(),
      is_active: true,
    };
    const nextProducts = [product, ...products];
    if (persist(PRODUCT_KEY, nextProducts)) {
      products = nextProducts;
      renderDashboard();
    }
  };
  document.querySelectorAll(".product-toggle").forEach(button => button.onclick = event => {
    const id = event.currentTarget.dataset.id;
    products = products.map(product => String(product.id) === id
      ? { ...product, is_active: product.is_active === false }
      : product);
    if (persist(PRODUCT_KEY, products)) renderDashboard();
  });
}

function ordersView() {
  const rows = [...orders].sort((a, b) => new Date(b.created_at || b.date) - new Date(a.created_at || a.date));
  return `<div class="admin-card"><table class="admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Payment</th><th>Total</th><th>Status</th><th>Delivery coordinates</th></tr></thead><tbody>${rows.map(orderRow).join("") || `<tr><td colspan="7">No backend orders yet.</td></tr>`}</tbody></table></div>`;
}

function productsView(categories) {
  const options = categories.map(category => `<option>${escapeHtml(category)}</option>`).join("");
  return `<div class="admin-card"><h2>Manage demo products</h2><form id="product-form" class="product-form"><div class="field"><label>Product name</label><input name="title" required placeholder="Everyday Backpack"></div><div class="field"><label>Category</label><select name="category">${options}</select></div><div class="field"><label>Price</label><input name="price" type="number" min="1" required placeholder="1999"></div><div class="field"><label>Description</label><input name="description" placeholder="Product details"></div><div class="field"><label>Image URL</label><input name="image" placeholder="https://..."></div><button class="btn accent">Add product</button></form><table class="admin-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Visibility</th><th>Action</th></tr></thead><tbody>${products.map(product => `<tr><td><strong>${escapeHtml(product.title)}</strong><br><small>${escapeHtml(product.description || product.desc)}</small></td><td>${escapeHtml(product.category)}</td><td>₹${Number(product.price).toLocaleString("en-IN")}</td><td class="${product.is_active ? "active-pill" : "inactive-pill"}">${product.is_active ? "Visible" : "Hidden"}</td><td><button class="product-toggle btn ghost" data-id="${escapeHtml(product.id)}">${product.is_active ? "Hide" : "Show"}</button></td></tr>`).join("")}</tbody></table></div>`;
}

function orderRow(order) {
  const statuses = ["placed", "processing", "shipped", "out_for_delivery", "delivered", "cancelled"];
  const createdAt = order.created_at || order.date;
  const items = Array.isArray(order.items) ? order.items : [];
  const latitude = order.latitude ?? "";
  const longitude = order.longitude ?? "";
  return `<tr><td><strong>#${escapeHtml(order.id)}</strong><br><small>${createdAt ? new Date(createdAt).toLocaleString("en-IN") : "Date unavailable"}</small></td><td>${escapeHtml(order.customer_name)}<br><small>${escapeHtml(order.customer_phone)}<br>${escapeHtml(order.customer_email)}</small></td><td>${items.map(item => `${escapeHtml(item.title)} x ${Number(item.qty || item.quantity || 0)}`).join("<br>")}</td><td>${escapeHtml(order.payment_method || "-")}</td><td>₹${Number(order.total || 0).toLocaleString("en-IN")}</td><td><select class="status-select" data-id="${escapeHtml(order.id)}">${statuses.map(status => `<option ${status === order.status ? "selected" : ""} value="${status}">${status.replaceAll("_", " ")}</option>`).join("")}</select></td><td><div class="field-row"><input class="status-select" name="latitude-${escapeHtml(order.id)}" type="number" step="any" min="-90" max="90" value="${escapeHtml(latitude)}" placeholder="Latitude"><input class="status-select" name="longitude-${escapeHtml(order.id)}" type="number" step="any" min="-180" max="180" value="${escapeHtml(longitude)}" placeholder="Longitude"></div><button class="location-save btn ghost" data-id="${escapeHtml(order.id)}">Save location</button>${latitude !== "" && longitude !== "" ? `<br><a class="location-link" href="https://www.google.com/maps?q=${encodeURIComponent(latitude)},${encodeURIComponent(longitude)}" target="_blank" rel="noreferrer">Map</a>` : ""}</td></tr>`;
}

window.addEventListener("storage", event => {
  if (event.key === PRODUCT_KEY) products = loadProducts();
  renderDashboard();
});

if (adminToken) {
  loadOrders().catch(error => {
    adminToken = "";
    sessionStorage.removeItem("nuvo_admin_token_v1");
    renderLogin(`Could not load orders: ${error.message}`);
  });
} else {
  renderDashboard();
}
