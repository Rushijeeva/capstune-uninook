const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data", "db.json");

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 32).toString("hex");
  return { salt, hash };
}

function checkPassword(password, salt, hash) {
  const next = crypto.scryptSync(password, salt, 32).toString("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(next, "hex"));
  } catch {
    return false;
  }
}

function seed() {
  const admin = hashPassword("admin123");
  const aisha = hashPassword("student123");
  const rohan = hashPassword("student123");
  return {
    users: [
      {
        id: "u-admin",
        name: "Campus Admin",
        email: "admin@uninook.edu",
        role: "admin",
        hostel: "Student Affairs",
        phone: "Campus desk",
        branch: "Student Affairs",
        year: "",
        bio: "Locks meetup slots for campus exchanges.",
        salt: admin.salt,
        hash: admin.hash,
      },
      {
        id: "u-1",
        name: "Aisha Khan",
        email: "aisha@student.edu",
        role: "student",
        hostel: "Maple Hall",
        phone: "90000 11111",
        branch: "Mathematics",
        year: "2",
        bio: "Selling last semester's books before the break.",
        salt: aisha.salt,
        hash: aisha.hash,
      },
      {
        id: "u-2",
        name: "Rohan Patel",
        email: "rohan@student.edu",
        role: "student",
        hostel: "Cedar Block",
        phone: "90000 22222",
        branch: "Computer Science",
        year: "3",
        bio: "Hostel move-out. Happy to meet at the lobby.",
        salt: rohan.salt,
        hash: rohan.hash,
      },
    ],
    listings: [
      {
        id: "l-1",
        sellerId: "u-1",
        title: "Linear Algebra, 4th edition",
        category: "Books",
        course: "MA201",
        price: 350,
        negotiable: true,
        condition: "Good",
        description: "Used one semester. Chapters 1–4 highlighted. No missing pages.",
        preferredDate: "2026-12-18",
        preferredTime: "16:30",
        meetup: "Library steps",
        image: "",
        status: "approved",
        adminDate: "2026-12-18",
        adminTime: "16:30",
        adminNote: "Approved. Bring college ID.",
        views: 12,
        createdAt: Date.now() - 86400000 * 3,
      },
      {
        id: "l-2",
        sellerId: "u-2",
        title: "Desk lamp and extension board",
        category: "Hostel",
        course: "",
        price: 500,
        negotiable: true,
        condition: "Like new",
        description: "Warm light, 4-socket board. Selling because of hostel move-out.",
        preferredDate: "2026-12-16",
        preferredTime: "18:00",
        meetup: "Cedar Block lobby",
        image: "",
        status: "pending",
        views: 0,
        createdAt: Date.now() - 3600000 * 8,
      },
    ],
    interests: [],
    saves: [],
    offers: [],
    notifications: [],
    sessions: [],
    passwordResets: [],
    exchanges: [],
  };
}

function migrate(db) {
  db.interests = db.interests || [];
  db.saves = db.saves || [];
  db.offers = db.offers || [];
  db.notifications = db.notifications || [];
  db.sessions = db.sessions || [];
  db.passwordResets = db.passwordResets || [];
  db.exchanges = db.exchanges || [];
  db.users.forEach((u) => {
    if (u.branch == null) u.branch = u.role === "admin" ? "Student Affairs" : "";
    if (u.year == null) u.year = "";
    if (u.bio == null) u.bio = "";
  });
  db.listings.forEach((l) => {
    if (l.course == null) l.course = "";
    if (l.negotiable == null) l.negotiable = true;
    if (l.views == null) l.views = 0;
  });
  return db;
}

function loadDb() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const data = seed();
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
    return data;
  }
  const data = migrate(JSON.parse(fs.readFileSync(DATA_FILE, "utf8")));
  saveDb(data);
  return data;
}

function saveDb(db) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

function uid(prefix) {
  return prefix + "-" + crypto.randomBytes(4).toString("hex");
}

function notify(db, userId, text, kind) {
  db.notifications.unshift({
    id: uid("n"),
    userId,
    text,
    kind: kind || "info",
    read: false,
    createdAt: Date.now(),
  });
}

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    hostel: u.hostel,
    phone: u.phone,
    branch: u.branch || "",
    year: u.year || "",
    bio: u.bio || "",
  };
}

function listingWithSeller(db, listing, reveal, viewerId) {
  const seller = db.users.find((u) => u.id === listing.sellerId);
  const offers = db.offers.filter((o) => o.listingId === listing.id);
  const mine = viewerId ? offers.find((o) => o.buyerId === viewerId && o.status !== "declined") : null;
  const open = offers.filter((o) => o.status === "pending");
  return {
    ...listing,
    saved: viewerId ? db.saves.some((s) => s.userId === viewerId && s.listingId === listing.id) : false,
    offerCount: offers.length,
    pendingOffers: open.length,
    myOffer: mine ? { id: mine.id, amount: mine.amount, status: mine.status, message: mine.message } : null,
    seller: seller
      ? {
          id: seller.id,
          name: seller.name,
          hostel: seller.hostel,
          branch: seller.branch || "",
          year: seller.year || "",
          email: reveal ? seller.email : undefined,
          phone: reveal ? seller.phone : undefined,
        }
      : null,
  };
}

const app = express();
app.use(express.json({ limit: "800kb" }));
app.use(express.static(path.join(__dirname, "public")));

function auth(requiredRole) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    const db = loadDb();
    const session = db.sessions.find((s) => s.token === token && s.expires > Date.now());
    if (!session) return res.status(401).json({ error: "Please log in." });
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) return res.status(401).json({ error: "Account not found." });
    if (requiredRole && user.role !== requiredRole) {
      return res.status(403).json({ error: "Not allowed." });
    }
    req.db = db;
    req.user = user;
    req.token = token;
    next();
  };
}

app.post("/api/auth/register", (req, res) => {
  const db = loadDb();
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const hostel = String(req.body.hostel || "").trim();
  const phone = String(req.body.phone || "").trim();
  const branch = String(req.body.branch || "").trim();
  const year = String(req.body.year || "").trim();
  if (!name || !email || !hostel || !phone || password.length < 6) {
    return res.status(400).json({ error: "Fill every field. Password must be 6+ characters." });
  }
  if (db.users.some((u) => u.email === email)) {
    return res.status(400).json({ error: "That email is already registered." });
  }
  const { salt, hash } = hashPassword(password);
  const user = {
    id: uid("u"),
    name,
    email,
    role: "student",
    hostel,
    phone,
    branch,
    year,
    bio: "",
    salt,
    hash,
  };
  db.users.push(user);
  const token = crypto.randomBytes(24).toString("hex");
  db.sessions.push({ token, userId: user.id, expires: Date.now() + 7 * 86400000 });
  notify(db, "u-admin", name + " joined UniNook.", "user");
  saveDb(db);
  res.json({ token, user: publicUser(user) });
});

app.post("/api/auth/login", (req, res) => {
  const db = loadDb();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const role = String(req.body.role || "student");
  const user = db.users.find((u) => u.email === email && u.role === role);
  if (!user || !checkPassword(password, user.salt, user.hash)) {
    return res.status(401).json({ error: "No matching account. Check email, password, and role." });
  }
  const token = crypto.randomBytes(24).toString("hex");
  db.sessions.push({ token, userId: user.id, expires: Date.now() + 7 * 86400000 });
  saveDb(db);
  res.json({ token, user: publicUser(user) });
});

app.post("/api/auth/logout", auth(), (req, res) => {
  req.db.sessions = req.db.sessions.filter((s) => s.token !== req.token);
  saveDb(req.db);
  res.json({ ok: true });
});

app.post("/api/auth/forgot", (req, res) => {
  const db = loadDb();
  const email = String(req.body.email || "").trim().toLowerCase();
  const role = String(req.body.role || "student");
  if (!email) {
    return res.status(400).json({ error: "Enter your account email." });
  }
  const user = db.users.find((u) => u.email === email && u.role === role);
  if (!user) {
    return res.status(404).json({ error: "No matching account found for that email and role." });
  }
  const code = String(crypto.randomInt(100000, 1000000));
  db.passwordResets.forEach((r) => {
    if (r.userId === user.id && !r.used) r.used = true;
  });
  db.passwordResets.unshift({
    id: uid("pr"),
    userId: user.id,
    email: user.email,
    code,
    expiresAt: Date.now() + 15 * 60 * 1000,
    used: false,
    createdAt: Date.now(),
  });
  saveDb(db);
  res.json({ ok: true, demoCode: code, expiresInMinutes: 15 });
});

app.post("/api/auth/reset", (req, res) => {
  const db = loadDb();
  const email = String(req.body.email || "").trim().toLowerCase();
  const role = String(req.body.role || "student");
  const code = String(req.body.code || "").trim();
  const password = String(req.body.password || "");
  if (!email || !code || password.length < 6) {
    return res.status(400).json({ error: "Enter your email, 6-digit code, and a 6+ character password." });
  }
  const user = db.users.find((u) => u.email === email && u.role === role);
  if (!user) {
    return res.status(404).json({ error: "No matching account found." });
  }
  const reset = db.passwordResets.find(
    (r) => r.userId === user.id && r.code === code && !r.used && r.expiresAt > Date.now()
  );
  if (!reset) {
    return res.status(400).json({ error: "Invalid or expired reset code." });
  }
  const { salt, hash } = hashPassword(password);
  user.salt = salt;
  user.hash = hash;
  reset.used = true;
  db.sessions = db.sessions.filter((s) => s.userId !== user.id);
  notify(db, user.id, "Your password was reset successfully.", "info");
  saveDb(db);
  res.json({ ok: true });
});

app.get("/api/auth/me", auth(), (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.patch("/api/auth/me", auth(), (req, res) => {
  const user = req.db.users.find((u) => u.id === req.user.id);
  const name = String(req.body.name || "").trim();
  const hostel = String(req.body.hostel || "").trim();
  const phone = String(req.body.phone || "").trim();
  if (!name || !hostel || !phone) {
    return res.status(400).json({ error: "Name, hostel, and phone are required." });
  }
  user.name = name;
  user.hostel = hostel;
  user.phone = phone;
  user.branch = String(req.body.branch || "").trim();
  user.year = String(req.body.year || "").trim();
  user.bio = String(req.body.bio || "").trim().slice(0, 240);
  saveDb(req.db);
  res.json({ user: publicUser(user) });
});

function deleteStudentData(db, userId) {
  const userListingIds = db.listings.filter((l) => l.sellerId === userId).map((l) => l.id);
  db.users = db.users.filter((u) => u.id !== userId);
  db.sessions = db.sessions.filter((s) => s.userId !== userId);
  db.passwordResets = db.passwordResets.filter((r) => r.userId !== userId);
  db.notifications = db.notifications.filter((n) => n.userId !== userId);
  db.saves = db.saves.filter((s) => s.userId !== userId && !userListingIds.includes(s.listingId));
  db.interests = db.interests.filter(
    (i) => i.buyerId !== userId && i.sellerId !== userId && !userListingIds.includes(i.listingId)
  );
  db.offers = db.offers.filter(
    (o) => o.buyerId !== userId && o.sellerId !== userId && !userListingIds.includes(o.listingId)
  );
  db.exchanges = db.exchanges.filter(
    (x) =>
      x.requesterId !== userId &&
      x.ownerId !== userId &&
      !userListingIds.includes(x.targetListingId) &&
      !userListingIds.includes(x.offeredListingId)
  );
  db.listings = db.listings.filter((l) => l.sellerId !== userId);
}

app.delete("/api/auth/me", auth("student"), (req, res) => {
  deleteStudentData(req.db, req.user.id);
  notify(req.db, "u-admin", req.user.name + " deleted their account.", "user");
  saveDb(req.db);
  res.json({ ok: true });
});

app.get("/api/listings", auth(), (req, res) => {
  const { status, category, q, mine, sort, max } = req.query;
  let items = req.db.listings;
  if (mine === "1") items = items.filter((l) => l.sellerId === req.user.id);
  else if (req.user.role !== "admin") items = items.filter((l) => l.status === "approved");
  else if (status) items = items.filter((l) => l.status === status);
  if (category && category !== "All") items = items.filter((l) => l.category === category);
  if (max) {
    const cap = Number(max);
    if (cap > 0) items = items.filter((l) => l.price <= cap);
  }
  if (q) {
    const needle = String(q).toLowerCase();
    items = items.filter((l) =>
      (l.title + " " + l.description + " " + l.category + " " + (l.course || "")).toLowerCase().includes(needle)
    );
  }
  items = items.slice();
  if (sort === "price-asc") items.sort((a, b) => a.price - b.price);
  else if (sort === "price-desc") items.sort((a, b) => b.price - a.price);
  else items.sort((a, b) => b.createdAt - a.createdAt);
  const reveal = req.user.role === "admin";
  res.json(items.map((l) => listingWithSeller(req.db, l, reveal || l.sellerId === req.user.id, req.user.id)));
});

app.get("/api/listings/:id", auth(), (req, res) => {
  const listing = req.db.listings.find((l) => l.id === req.params.id);
  if (!listing) return res.status(404).json({ error: "Listing not found." });
  if (listing.sellerId !== req.user.id) listing.views = (listing.views || 0) + 1;
  const reveal =
    req.user.role === "admin" ||
    listing.sellerId === req.user.id ||
    listing.status === "approved";
  saveDb(req.db);
  res.json(listingWithSeller(req.db, listing, reveal, req.user.id));
});

app.post("/api/listings", auth("student"), (req, res) => {
  const title = String(req.body.title || "").trim();
  const category = String(req.body.category || "").trim();
  const course = String(req.body.course || "").trim();
  const price = Number(req.body.price);
  const condition = String(req.body.condition || "").trim();
  const description = String(req.body.description || "").trim();
  const preferredDate = String(req.body.preferredDate || "");
  const preferredTime = String(req.body.preferredTime || "");
  const meetup = String(req.body.meetup || "").trim();
  const image = String(req.body.image || "");
  const negotiable = Boolean(req.body.negotiable);
  if (!title || !category || !condition || !description || !preferredDate || !preferredTime || !meetup || !price) {
    return res.status(400).json({ error: "Please complete every listing field." });
  }
  if (image && image.length > 700000) {
    return res.status(400).json({ error: "Photo is too large. Use a smaller image." });
  }
  const listing = {
    id: uid("l"),
    sellerId: req.user.id,
    title,
    category,
    course,
    price,
    negotiable,
    condition,
    description,
    preferredDate,
    preferredTime,
    meetup,
    image,
    status: "pending",
    views: 0,
    createdAt: Date.now(),
  };
  req.db.listings.unshift(listing);
  notify(req.db, "u-admin", req.user.name + " listed “" + title + "” for review.", "listing");
  saveDb(req.db);
  res.json(listingWithSeller(req.db, listing, true, req.user.id));
});

app.delete("/api/listings/:id", auth(), (req, res) => {
  const listing = req.db.listings.find((l) => l.id === req.params.id);
  if (!listing) return res.status(404).json({ error: "Listing not found." });
  const owner = listing.sellerId === req.user.id;
  if (!owner && req.user.role !== "admin") return res.status(403).json({ error: "Not allowed." });
  if (owner && listing.status === "approved") {
    return res.status(400).json({ error: "Approved listings cannot be deleted. Mark sold instead." });
  }
  req.db.listings = req.db.listings.filter((l) => l.id !== listing.id);
  req.db.interests = req.db.interests.filter((i) => i.listingId !== listing.id);
  req.db.saves = req.db.saves.filter((s) => s.listingId !== listing.id);
  req.db.offers = req.db.offers.filter((o) => o.listingId !== listing.id);
  saveDb(req.db);
  res.json({ ok: true });
});

app.post("/api/listings/:id/approve", auth("admin"), (req, res) => {
  const listing = req.db.listings.find((l) => l.id === req.params.id);
  if (!listing) return res.status(404).json({ error: "Listing not found." });
  listing.status = "approved";
  listing.adminDate = String(req.body.adminDate || listing.preferredDate);
  listing.adminTime = String(req.body.adminTime || listing.preferredTime);
  listing.meetup = String(req.body.meetup || listing.meetup).trim();
  listing.adminNote = String(req.body.adminNote || "").trim();
  notify(
    req.db,
    listing.sellerId,
    "“" + listing.title + "” is live. Meetup " + listing.meetup + " · " + listing.adminDate + " " + listing.adminTime + ".",
    "approved"
  );
  saveDb(req.db);
  res.json(listingWithSeller(req.db, listing, true, req.user.id));
});

app.post("/api/listings/:id/reject", auth("admin"), (req, res) => {
  const listing = req.db.listings.find((l) => l.id === req.params.id);
  if (!listing) return res.status(404).json({ error: "Listing not found." });
  listing.status = "rejected";
  listing.adminNote = String(req.body.adminNote || "Rejected by admin.").trim();
  notify(req.db, listing.sellerId, "“" + listing.title + "” was not approved. " + listing.adminNote, "rejected");
  saveDb(req.db);
  res.json(listingWithSeller(req.db, listing, true, req.user.id));
});

app.post("/api/listings/:id/sold", auth("student"), (req, res) => {
  const listing = req.db.listings.find((l) => l.id === req.params.id);
  if (!listing || listing.sellerId !== req.user.id) {
    return res.status(404).json({ error: "Listing not found." });
  }
  if (listing.status !== "approved") {
    return res.status(400).json({ error: "Only approved listings can be marked sold." });
  }
  listing.status = "sold";
  req.db.offers
    .filter((o) => o.listingId === listing.id && o.status === "pending")
    .forEach((o) => {
      o.status = "declined";
      notify(req.db, o.buyerId, "“" + listing.title + "” was marked sold.", "sold");
    });
  saveDb(req.db);
  res.json(listingWithSeller(req.db, listing, true, req.user.id));
});

app.post("/api/listings/:id/save", auth("student"), (req, res) => {
  const listing = req.db.listings.find((l) => l.id === req.params.id);
  if (!listing || listing.status !== "approved") {
    return res.status(404).json({ error: "Only live listings can be saved." });
  }
  const existing = req.db.saves.find((s) => s.userId === req.user.id && s.listingId === listing.id);
  if (existing) {
    req.db.saves = req.db.saves.filter((s) => s.id !== existing.id);
    saveDb(req.db);
    return res.json({ saved: false });
  }
  req.db.saves.unshift({
    id: uid("s"),
    userId: req.user.id,
    listingId: listing.id,
    createdAt: Date.now(),
  });
  saveDb(req.db);
  res.json({ saved: true });
});

app.get("/api/saves", auth("student"), (req, res) => {
  const ids = req.db.saves.filter((s) => s.userId === req.user.id).map((s) => s.listingId);
  const items = req.db.listings
    .filter((l) => ids.includes(l.id))
    .sort((a, b) => b.createdAt - a.createdAt);
  res.json(items.map((l) => listingWithSeller(req.db, l, l.sellerId === req.user.id, req.user.id)));
});

app.post("/api/listings/:id/offers", auth("student"), (req, res) => {
  const listing = req.db.listings.find((l) => l.id === req.params.id);
  if (!listing || listing.status !== "approved") {
    return res.status(404).json({ error: "Listing is not available." });
  }
  if (listing.sellerId === req.user.id) {
    return res.status(400).json({ error: "You cannot offer on your own listing." });
  }
  if (!listing.negotiable) {
    return res.status(400).json({ error: "This seller set a firm price. Send an enquiry instead." });
  }
  const amount = Number(req.body.amount);
  const message = String(req.body.message || "").trim();
  if (!amount || amount < 1) return res.status(400).json({ error: "Enter an offer amount." });
  if (amount >= listing.price) {
    return res.status(400).json({ error: "Offer less than the listed price, or enquire to buy at full price." });
  }
  let offer = req.db.offers.find(
    (o) => o.listingId === listing.id && o.buyerId === req.user.id && o.status === "pending"
  );
  if (offer) {
    offer.amount = amount;
    offer.message = message;
    offer.createdAt = Date.now();
  } else {
    offer = {
      id: uid("o"),
      listingId: listing.id,
      buyerId: req.user.id,
      sellerId: listing.sellerId,
      amount,
      message,
      status: "pending",
      createdAt: Date.now(),
    };
    req.db.offers.unshift(offer);
  }
  notify(
    req.db,
    listing.sellerId,
    req.user.name + " offered ₹" + amount + " on “" + listing.title + "”.",
    "offer"
  );
  saveDb(req.db);
  res.json(offer);
});

app.get("/api/offers", auth(), (req, res) => {
  const mine =
    req.user.role === "admin"
      ? req.db.offers
      : req.db.offers.filter((o) => o.sellerId === req.user.id || o.buyerId === req.user.id);
  const rows = mine.map((o) => {
    const listing = req.db.listings.find((l) => l.id === o.listingId);
    const buyer = req.db.users.find((u) => u.id === o.buyerId);
    const seller = req.db.users.find((u) => u.id === o.sellerId);
    return {
      ...o,
      listingTitle: listing?.title || "Removed listing",
      listingPrice: listing?.price,
      listingStatus: listing?.status,
      buyer: buyer ? publicUser(buyer) : null,
      seller: seller ? { id: seller.id, name: seller.name } : null,
    };
  });
  res.json(rows);
});

app.post("/api/offers/:id/accept", auth("student"), (req, res) => {
  const offer = req.db.offers.find((o) => o.id === req.params.id);
  if (!offer || offer.sellerId !== req.user.id) return res.status(404).json({ error: "Offer not found." });
  if (offer.status !== "pending") return res.status(400).json({ error: "That offer is already closed." });
  const listing = req.db.listings.find((l) => l.id === offer.listingId);
  if (!listing || listing.status !== "approved") {
    return res.status(400).json({ error: "Listing is no longer live." });
  }
  offer.status = "accepted";
  listing.price = offer.amount;
  listing.negotiable = false;
  req.db.offers
    .filter((o) => o.listingId === listing.id && o.id !== offer.id && o.status === "pending")
    .forEach((o) => {
      o.status = "declined";
      notify(req.db, o.buyerId, "Another offer was accepted on “" + listing.title + "”.", "offer");
    });
  notify(
    req.db,
    offer.buyerId,
    req.user.name + " accepted ₹" + offer.amount + " for “" + listing.title + "”. Meet at the approved slot.",
    "offer"
  );
  saveDb(req.db);
  res.json({ ok: true });
});

app.post("/api/offers/:id/decline", auth("student"), (req, res) => {
  const offer = req.db.offers.find((o) => o.id === req.params.id);
  if (!offer || offer.sellerId !== req.user.id) return res.status(404).json({ error: "Offer not found." });
  if (offer.status !== "pending") return res.status(400).json({ error: "That offer is already closed." });
  offer.status = "declined";
  const listing = req.db.listings.find((l) => l.id === offer.listingId);
  notify(
    req.db,
    offer.buyerId,
    "Your offer on “" + (listing?.title || "a listing") + "” was declined.",
    "offer"
  );
  saveDb(req.db);
  res.json({ ok: true });
});

app.get("/api/exchanges", auth(), (req, res) => {
  const mine =
    req.user.role === "admin"
      ? req.db.exchanges
      : req.db.exchanges.filter((x) => x.ownerId === req.user.id || x.requesterId === req.user.id);
  const rows = mine
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((x) => {
      const target = req.db.listings.find((l) => l.id === x.targetListingId);
      const offered = x.offeredListingId
        ? req.db.listings.find((l) => l.id === x.offeredListingId)
        : null;
      const requester = req.db.users.find((u) => u.id === x.requesterId);
      const owner = req.db.users.find((u) => u.id === x.ownerId);
      return {
        ...x,
        targetTitle: target?.title || "Removed listing",
        targetCategory: target?.category || "",
        targetPrice: target?.price,
        targetStatus: target?.status,
        targetMeetup: target?.meetup || "",
        targetDate: target?.adminDate || target?.preferredDate || "",
        targetTime: target?.adminTime || target?.preferredTime || "",
        offeredTitle: offered ? offered.title : x.offeredItem || "",
        offeredCategory: offered ? offered.category : x.offeredCategory || "",
        offeredPrice: offered?.price,
        requester: requester ? publicUser(requester) : null,
        owner: owner ? { id: owner.id, name: owner.name, hostel: owner.hostel } : null,
      };
    });
  res.json(rows);
});

app.post("/api/exchanges", auth("student"), (req, res) => {
  const targetListingId = String(req.body.targetListingId || "").trim();
  const offeredListingId = String(req.body.offeredListingId || "").trim();
  const offeredItem = String(req.body.offeredItem || "").trim();
  const offeredCategory = String(req.body.offeredCategory || "Books").trim();
  const cashDiff = Number(req.body.cashDiff || 0);
  const meetup = String(req.body.meetup || "").trim();
  const message = String(req.body.message || "").trim();

  const target = req.db.listings.find((l) => l.id === targetListingId);
  if (!target || target.status !== "approved") {
    return res.status(404).json({ error: "Selected listing is not available for exchange." });
  }
  if (target.sellerId === req.user.id) {
    return res.status(400).json({ error: "You cannot exchange with your own listing." });
  }
  let offered = null;
  if (offeredListingId) {
    offered = req.db.listings.find((l) => l.id === offeredListingId && l.sellerId === req.user.id);
    if (!offered) {
      return res.status(400).json({ error: "Select one of your own listings or describe an item to offer." });
    }
  } else if (!offeredItem) {
    return res.status(400).json({ error: "Choose one of your listings or describe the item you want to swap." });
  }
  if (cashDiff < 0 || Number.isNaN(cashDiff)) {
    return res.status(400).json({ error: "Cash top-up cannot be negative." });
  }
  const exchange = {
    id: uid("x"),
    targetListingId: target.id,
    ownerId: target.sellerId,
    requesterId: req.user.id,
    offeredListingId: offered ? offered.id : "",
    offeredItem: offered ? offered.title : offeredItem,
    offeredCategory: offered ? offered.category : offeredCategory,
    cashDiff,
    meetup: meetup || target.meetup || "",
    message,
    status: "pending",
    createdAt: Date.now(),
  };
  req.db.exchanges.unshift(exchange);
  const swapLabel = offered ? offered.title : offeredItem;
  notify(
    req.db,
    target.sellerId,
    req.user.name + " proposed swapping “" + swapLabel + "” for your “" + target.title + "”.",
    "exchange"
  );
  saveDb(req.db);
  res.json(exchange);
});

app.post("/api/exchanges/:id/accept", auth("student"), (req, res) => {
  const exchange = req.db.exchanges.find((x) => x.id === req.params.id);
  if (!exchange || exchange.ownerId !== req.user.id) {
    return res.status(404).json({ error: "Exchange request not found." });
  }
  if (exchange.status !== "pending") {
    return res.status(400).json({ error: "That exchange request is already closed." });
  }
  const target = req.db.listings.find((l) => l.id === exchange.targetListingId);
  if (!target || target.status !== "approved") {
    return res.status(400).json({ error: "That listing is no longer live." });
  }
  exchange.status = "accepted";
  req.db.exchanges
    .filter((x) => x.targetListingId === target.id && x.id !== exchange.id && x.status === "pending")
    .forEach((x) => {
      x.status = "declined";
      notify(req.db, x.requesterId, "Another exchange was accepted on “" + target.title + "”.", "exchange");
    });
  notify(
    req.db,
    exchange.requesterId,
    req.user.name + " accepted your exchange for “" + target.title + "”. Meet at " + (exchange.meetup || target.meetup || "the approved slot") + ".",
    "exchange"
  );
  saveDb(req.db);
  res.json({ ok: true });
});

app.post("/api/exchanges/:id/decline", auth("student"), (req, res) => {
  const exchange = req.db.exchanges.find((x) => x.id === req.params.id);
  if (!exchange || exchange.ownerId !== req.user.id) {
    return res.status(404).json({ error: "Exchange request not found." });
  }
  if (exchange.status !== "pending") {
    return res.status(400).json({ error: "That exchange request is already closed." });
  }
  exchange.status = "declined";
  const target = req.db.listings.find((l) => l.id === exchange.targetListingId);
  notify(
    req.db,
    exchange.requesterId,
    "Your exchange request for “" + (target?.title || "a listing") + "” was declined.",
    "exchange"
  );
  saveDb(req.db);
  res.json({ ok: true });
});

app.delete("/api/exchanges/:id", auth(), (req, res) => {
  const exchange = req.db.exchanges.find((x) => x.id === req.params.id);
  if (!exchange) return res.status(404).json({ error: "Exchange request not found." });
  const canDelete =
    req.user.role === "admin" ||
    (exchange.requesterId === req.user.id && exchange.status === "pending");
  if (!canDelete) return res.status(403).json({ error: "Not allowed." });
  req.db.exchanges = req.db.exchanges.filter((x) => x.id !== exchange.id);
  saveDb(req.db);
  res.json({ ok: true });
});

app.post("/api/listings/:id/interest", auth("student"), (req, res) => {
  const listing = req.db.listings.find((l) => l.id === req.params.id);
  if (!listing || listing.status !== "approved") {
    return res.status(404).json({ error: "Listing is not available." });
  }
  if (listing.sellerId === req.user.id) {
    return res.status(400).json({ error: "You cannot enquire on your own listing." });
  }
  const message = String(req.body.message || "").trim();
  if (!message) return res.status(400).json({ error: "Write a short message." });
  const interest = {
    id: uid("i"),
    listingId: listing.id,
    buyerId: req.user.id,
    sellerId: listing.sellerId,
    message,
    createdAt: Date.now(),
  };
  req.db.interests.unshift(interest);
  notify(req.db, listing.sellerId, req.user.name + " asked about “" + listing.title + "”.", "enquiry");
  saveDb(req.db);
  res.json({ ok: true });
});

app.get("/api/interests", auth(), (req, res) => {
  const mine =
    req.user.role === "admin"
      ? req.db.interests
      : req.db.interests.filter((i) => i.sellerId === req.user.id || i.buyerId === req.user.id);
  const rows = mine.map((i) => {
    const listing = req.db.listings.find((l) => l.id === i.listingId);
    const buyer = req.db.users.find((u) => u.id === i.buyerId);
    const seller = req.db.users.find((u) => u.id === i.sellerId);
    return {
      ...i,
      listingTitle: listing?.title,
      buyer: buyer ? publicUser(buyer) : null,
      sellerName: seller?.name,
      mine: i.buyerId === req.user.id,
    };
  });
  res.json(rows);
});

app.get("/api/notifications", auth(), (req, res) => {
  const rows = req.db.notifications.filter((n) => n.userId === req.user.id).slice(0, 40);
  res.json(rows);
});

app.post("/api/notifications/read", auth(), (req, res) => {
  req.db.notifications.forEach((n) => {
    if (n.userId === req.user.id) n.read = true;
  });
  saveDb(req.db);
  res.json({ ok: true });
});

app.get("/api/admin/users", auth("admin"), (req, res) => {
  const students = req.db.users
    .filter((u) => u.role === "student")
    .map((u) => ({
      ...publicUser(u),
      listings: req.db.listings.filter((l) => l.sellerId === u.id).length,
      offers: req.db.offers.filter((o) => o.buyerId === u.id || o.sellerId === u.id).length,
    }));
  res.json(students);
});

app.delete("/api/admin/users/:id", auth("admin"), (req, res) => {
  const student = req.db.users.find((u) => u.id === req.params.id && u.role === "student");
  if (!student) return res.status(404).json({ error: "Student not found." });
  deleteStudentData(req.db, student.id);
  notify(req.db, "u-admin", "Removed student account: " + student.name + ".", "user");
  saveDb(req.db);
  res.json({ ok: true });
});

app.get("/api/admin/stats", auth("admin"), (req, res) => {
  const listings = req.db.listings;
  res.json({
    pending: listings.filter((l) => l.status === "pending").length,
    approved: listings.filter((l) => l.status === "approved").length,
    rejected: listings.filter((l) => l.status === "rejected").length,
    sold: listings.filter((l) => l.status === "sold").length,
    students: req.db.users.filter((u) => u.role === "student").length,
    offers: req.db.offers.filter((o) => o.status === "pending").length,
    exchanges: req.db.exchanges.filter((x) => x.status === "pending").length,
    saves: req.db.saves.length,
  });
});

app.get("/api/dashboard", auth(), (req, res) => {
  const db = req.db;
  const user = req.user;
  const withSeller = (item, reveal) => listingWithSeller(db, item, reveal, user.id);
  const interestRows = (rows) =>
    rows.map((i) => {
      const listing = db.listings.find((l) => l.id === i.listingId);
      const buyer = db.users.find((u) => u.id === i.buyerId);
      return { ...i, listingTitle: listing?.title, buyer: buyer ? publicUser(buyer) : null };
    });

  if (user.role === "admin") {
    const pending = db.listings.filter((l) => l.status === "pending").sort((a, b) => b.createdAt - a.createdAt);
    return res.json({
      role: "admin",
      stats: {
        pending: pending.length,
        approved: db.listings.filter((l) => l.status === "approved").length,
        rejected: db.listings.filter((l) => l.status === "rejected").length,
        sold: db.listings.filter((l) => l.status === "sold").length,
        students: db.users.filter((u) => u.role === "student").length,
        enquiries: db.interests.length,
        offers: db.offers.filter((o) => o.status === "pending").length,
        exchanges: db.exchanges.filter((x) => x.status === "pending").length,
        saves: db.saves.length,
      },
      pending: pending.slice(0, 6).map((l) => withSeller(l, true)),
      latest: db.listings
        .slice()
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 6)
        .map((l) => withSeller(l, true)),
      interests: interestRows(db.interests.slice(0, 5)),
    });
  }

  const mine = db.listings.filter((l) => l.sellerId === user.id);
  const live = db.listings.filter((l) => l.status === "approved");
  const nextMeetup = mine
    .filter((l) => l.status === "approved")
    .sort((a, b) => String(a.adminDate).localeCompare(String(b.adminDate)))[0];
  const inbox = db.interests.filter((i) => i.sellerId === user.id || i.buyerId === user.id);
  const myOffers = db.offers.filter((o) => o.sellerId === user.id || o.buyerId === user.id);
  const myExchanges = db.exchanges.filter((x) => x.ownerId === user.id || x.requesterId === user.id);

  res.json({
    role: "student",
    stats: {
      pending: mine.filter((l) => l.status === "pending").length,
      approved: mine.filter((l) => l.status === "approved").length,
      sold: mine.filter((l) => l.status === "sold").length,
      rejected: mine.filter((l) => l.status === "rejected").length,
      market: live.length,
      enquiries: inbox.length,
      saved: db.saves.filter((s) => s.userId === user.id).length,
      offers: myOffers.filter((o) => o.status === "pending").length,
      exchanges: myExchanges.filter((x) => x.status === "pending").length,
    },
    nextMeetup: nextMeetup ? withSeller(nextMeetup, true) : null,
    mine: mine.sort((a, b) => b.createdAt - a.createdAt).slice(0, 4).map((l) => withSeller(l, true)),
    latest: live.sort((a, b) => b.createdAt - a.createdAt).slice(0, 4).map((l) => withSeller(l, false)),
    interests: interestRows(inbox.slice(0, 5)),
  });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  loadDb();
  console.log("UniNook running at http://localhost:" + PORT);
});
