const CATEGORIES = ["Books", "Electronics", "Stationery", "Clothes", "Hostel", "Other"];
const ICONS = { Books: "📚", Electronics: "🎧", Stationery: "✏️", Clothes: "👕", Hostel: "🛏️", Other: "🎒" };

let session = null;
let view = "auth";
let authTab = "login";
let flash = "";
let modal = null;
let filters = { q: "", category: "All", sort: "newest", max: "" };
let listings = [];
let interests = [];
let offers = [];
let exchanges = [];
let myListings = [];
let marketListings = [];
let saved = [];
let notices = [];
let stats = {};
let students = [];
let dashboard = {};
let forgotState = { step: 1, email: "", role: "student", demoCode: "" };
let exchangePresetTarget = "";

function esc(s = "") {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
function money(n) {
  return "₹" + Number(n).toLocaleString("en-IN");
}
function when(d, t) {
  return [d, t].filter(Boolean).join(" · ") || "Not set";
}
function ago(ts) {
  const mins = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return mins + "m ago";
  const hours = Math.round(mins / 60);
  if (hours < 24) return hours + "h ago";
  return Math.round(hours / 24) + "d ago";
}
function unreadCount() {
  return notices.filter((n) => !n.read).length;
}

async function boot() {
  if (!token()) {
    session = null;
    view = "auth";
    render();
    return;
  }
  try {
    const me = await api("/api/auth/me");
    session = me.user;
    view = "home";
    await refresh();
  } catch {
    setToken("");
    session = null;
    view = "auth";
    render();
  }
}

async function refresh() {
  if (!session) return render();
  notices = await api("/api/notifications");
  if (view === "home") {
    dashboard = await api("/api/dashboard");
  } else if (view === "market") {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.category && filters.category !== "All") params.set("category", filters.category);
    if (filters.sort) params.set("sort", filters.sort);
    if (filters.max) params.set("max", filters.max);
    listings = await api("/api/listings?" + params.toString());
  } else if (view === "mine") {
    listings = await api("/api/listings?mine=1");
    interests = await api("/api/interests");
  } else if (view === "saved") saved = await api("/api/saves");
  else if (view === "offers") offers = await api("/api/offers");
  else if (view === "exchange") {
    const [ex, all, mine] = await Promise.all([
      api("/api/exchanges"),
      api("/api/listings"),
      api("/api/listings?mine=1"),
    ]);
    exchanges = ex;
    marketListings = all.filter((l) => l.status === "approved" && l.sellerId !== session.id);
    myListings = mine;
  } else if (view === "inbox") interests = await api("/api/interests");
  else if (view === "admin-pending") {
    listings = await api("/api/listings?status=pending");
    stats = await api("/api/admin/stats");
  } else if (view === "admin-all") listings = await api("/api/listings");
  else if (view === "admin-users") students = await api("/api/admin/users");
  else if (view === "admin-offers") offers = await api("/api/offers");
  else if (view === "admin-exchanges") exchanges = await api("/api/exchanges");
  render();
}

function render() {
  document.getElementById("app").innerHTML = session ? appShell() : authShell();
  bind();
}

function flashHtml() {
  return flash ? `<div class="flash ${flash.type}">${esc(flash.text)}</div>` : "";
}

function authShell() {
  return `
    <div class="auth">
      <section class="auth-story">
        <div class="brand"><span class="mark">N</span> UniNook</div>
        <div>
          <h1>Campus trade, with a <em>locked</em> meetup.</h1>
          <p>List a textbook or a hostel extra, save what you want, and send a price offer. Admin still sets the date, time, and place before anything goes live.</p>
          <div class="points">
            <span>Save listings</span>
            <span>Negotiate a price</span>
            <span>Alerts when a stall is approved</span>
          </div>
        </div>
        <p>Student demo: aisha@student.edu / student123</p>
      </section>
      <section class="auth-box">
        <div class="panel">
          <div class="tabs">
            <button data-tab="login" class="${authTab === "login" ? "active" : ""}">Log in</button>
            <button data-tab="register" class="${authTab === "register" ? "active" : ""}">Join</button>
          </div>
          ${flashHtml()}
          ${authTab === "login" ? loginForm() : authTab === "forgot" ? forgotForm() : registerForm()}
          <div class="hint">Admin: <b>admin@uninook.edu</b> / <b>admin123</b></div>
        </div>
      </section>
    </div>`;
}

function loginForm() {
  return `
    <form id="login-form">
      <div class="field"><label>Email</label><input name="email" type="email" required placeholder="you@student.edu" /></div>
      <div class="field"><label>Password</label><input name="password" type="password" required /></div>
      <div class="field">
        <label>Enter as</label>
        <select name="role"><option value="student">Student</option><option value="admin">Admin</option></select>
      </div>
      <div class="auth-links">
        <button type="button" class="link-btn" id="open-forgot">Forgot password?</button>
      </div>
      <button class="btn btn-primary">Continue</button>
    </form>`;
}

function forgotForm() {
  if (forgotState.step === 2) {
    return `
      <div class="reset-head">
        <h2>Reset password</h2>
        <p class="meta">Enter the 6-digit code for <b>${esc(forgotState.email)}</b> and choose a new password.</p>
      </div>
      ${
        forgotState.demoCode
          ? `<div class="demo-code"><span>Demo reset code</span><strong>${esc(forgotState.demoCode)}</strong><small>Valid for 15 minutes (no email server connected).</small></div>`
          : ""
      }
      <form id="reset-form">
        <div class="field"><label>6-digit reset code</label><input name="code" required maxlength="6" placeholder="123456" value="${esc(forgotState.demoCode || "")}" /></div>
        <div class="field"><label>New password</label><input name="password" type="password" minlength="6" required placeholder="At least 6 characters" /></div>
        <div class="field"><label>Confirm password</label><input name="confirm" type="password" minlength="6" required placeholder="Re-enter password" /></div>
        <button class="btn btn-primary">Update password</button>
        <div class="auth-links center">
          <button type="button" class="link-btn" id="back-to-login">Back to log in</button>
        </div>
      </form>`;
  }
  return `
    <div class="reset-head">
      <h2>Forgot password</h2>
      <p class="meta">Enter your account email and role to generate a password reset code.</p>
    </div>
    <form id="forgot-form">
      <div class="field"><label>Email</label><input name="email" type="email" required placeholder="you@student.edu" value="${esc(forgotState.email || "")}" /></div>
      <div class="field">
        <label>Account role</label>
        <select name="role">
          <option value="student" ${forgotState.role === "student" ? "selected" : ""}>Student</option>
          <option value="admin" ${forgotState.role === "admin" ? "selected" : ""}>Admin</option>
        </select>
      </div>
      <button class="btn btn-primary">Get reset code</button>
      <div class="auth-links center">
        <button type="button" class="link-btn" id="back-to-login">Back to log in</button>
      </div>
    </form>`;
}

function registerForm() {
  return `
    <form id="register-form">
      <div class="field"><label>Full name</label><input name="name" required /></div>
      <div class="field"><label>Email</label><input name="email" type="email" required /></div>
      <div class="row2">
        <div class="field"><label>Password</label><input name="password" type="password" minlength="6" required /></div>
        <div class="field"><label>Phone</label><input name="phone" required /></div>
      </div>
      <div class="row2">
        <div class="field"><label>Branch</label><input name="branch" placeholder="Computer Science" /></div>
        <div class="field"><label>Year</label><input name="year" placeholder="2" /></div>
      </div>
      <div class="field"><label>Hostel / block</label><input name="hostel" required placeholder="Maple Hall" /></div>
      <button class="btn btn-primary">Create account</button>
    </form>`;
}

function appShell() {
  const studentNav = [
    ["home", "Home"],
    ["market", "Market"],
    ["sell", "List item"],
    ["mine", "My stall"],
    ["saved", "Saved"],
    ["offers", "Offers"],
    ["exchange", "Exchange"],
    ["inbox", "Enquiries"],
    ["alerts", "Alerts", unreadCount()],
    ["profile", "Profile"],
  ];
  const adminNav = [
    ["home", "Home"],
    ["admin-pending", "Approvals"],
    ["admin-all", "Listings"],
    ["admin-offers", "Offers"],
    ["admin-exchanges", "Exchanges"],
    ["admin-users", "Students"],
    ["alerts", "Alerts", unreadCount()],
    ["about", "About"],
  ];
  const nav = (session.role === "admin" ? adminNav : studentNav)
    .map(([id, label, count]) => {
      const badge = count ? `<span class="dot">${count}</span>` : "";
      return `<button data-view="${id}" class="${view === id ? "active" : ""}"><span>${label}</span>${badge}</button>`;
    })
    .join("");
  return `
    <div class="shell">
      <aside class="side">
        <button class="brand brand-btn" data-view="home"><span class="mark">N</span> UniNook</button>
        <nav class="side-nav">${nav}</nav>
        <div class="side-foot">
          <div class="who">
            <div class="avatar">${esc(session.name[0] || "U")}</div>
            <div><strong>${esc(session.name)}</strong><div class="meta">${esc(session.role)}${session.branch ? " · " + esc(session.branch) : ""}</div></div>
          </div>
          <button class="btn btn-ghost btn-sm" id="logout">Log out</button>
        </div>
      </aside>
      <div class="main">
        <main class="page">${page()}</main>
      </div>
    </div>
    ${modalHtml()}`;
}

function page() {
  if (view === "home") return homePage();
  if (view === "about") return aboutPage();
  if (view === "market") return marketPage();
  if (view === "sell") return sellPage();
  if (view === "mine") return minePage();
  if (view === "saved") return savedPage();
  if (view === "offers" || view === "admin-offers") return offersPage();
  if (view === "exchange" || view === "admin-exchanges") return exchangePage();
  if (view === "inbox") return inboxPage();
  if (view === "alerts") return alertsPage();
  if (view === "profile") return profilePage();
  if (view === "admin-pending") return adminPending();
  if (view === "admin-all") return adminAll();
  if (view === "admin-users") return adminUsers();
  return "";
}

function studentDashboard() {
  const s = dashboard.stats || {};
  const next = dashboard.nextMeetup;
  const mine = dashboard.mine || [];
  const latest = dashboard.latest || [];
  return `
    <section class="hero">
      <div>
        <div class="kicker">Home</div>
        <h1>Welcome back, ${esc(session.name.split(" ")[0])}.</h1>
        <p>Your stall, saved items, and price offers sit next to the meetup the admin locked.</p>
      </div>
      <div class="hero-actions">
        <button class="btn btn-accent" data-view="sell">List an item</button>
        <button class="btn btn-ghost" data-view="market">Browse market</button>
      </div>
    </section>
    <div class="stats">
      <div class="stat"><span>Waiting</span><b>${s.pending || 0}</b></div>
      <div class="stat"><span>Live</span><b>${s.approved || 0}</b></div>
      <div class="stat"><span>Saved</span><b>${s.saved || 0}</b></div>
      <div class="stat"><span>Open offers</span><b>${s.offers || 0}</b></div>
    </div>
    <div class="dash-grid">
      <article class="card dash-panel">
        <div class="kicker">Next meetup</div>
        <h2>Pickup slot</h2>
        ${
          next
            ? `<p class="dash-title">${esc(next.title)}</p>
               <p class="price">${money(next.price)}</p>
               <p class="meta">${esc(next.meetup)} · ${esc(when(next.adminDate, next.adminTime))}</p>
               ${next.adminNote ? `<p class="meta">${esc(next.adminNote)}</p>` : ""}`
            : `<p class="meta">No approved meetup yet. List an item and wait for the campus desk.</p>`
        }
      </article>
      <article class="card dash-panel">
        <div class="kicker">Campus</div>
        <h2>Market snapshot</h2>
        <p class="dash-title">${s.market || 0} live listings</p>
        <p class="meta">${s.enquiries || 0} enquiries on your account. Sold so far: ${s.sold || 0}.</p>
        <div class="actions" style="margin-top:12px">
          <button class="btn btn-primary btn-sm" data-view="market">Open marketplace</button>
          <button class="btn btn-ghost btn-sm" data-view="offers">Review offers</button>
        </div>
      </article>
    </div>
    <div class="dash-split">
      <section>
        <div class="section-head"><h2>Your listings</h2><button class="btn btn-ghost btn-sm" data-view="mine">See all</button></div>
        ${
          mine.length
            ? mine.map((l) => dashRow(l.title, `${l.category} · ${money(l.price)}`, `<span class="badge ${l.status}">${l.status}</span>`)).join("")
            : `<div class="empty card">You have not listed anything yet.</div>`
        }
      </section>
      <section>
        <div class="section-head"><h2>Latest on the market</h2><button class="btn btn-ghost btn-sm" data-view="market">Browse</button></div>
        ${latest.length ? `<div class="grid">${latest.map(card).join("")}</div>` : `<div class="empty card">Nothing is live yet.</div>`}
      </section>
    </div>`;
}

function adminDashboard() {
  const s = dashboard.stats || {};
  const pending = dashboard.pending || [];
  const latest = dashboard.latest || [];
  return `
    <section class="hero">
      <div>
        <div class="kicker">Admin</div>
        <h1>Campus desk.</h1>
        <p>Approve a date, time, and place. Students can then save a stall or send a price offer.</p>
      </div>
      <button class="btn btn-accent" data-view="admin-pending">Review queue</button>
    </section>
    <div class="stats">
      <div class="stat"><span>Pending</span><b>${s.pending || 0}</b></div>
      <div class="stat"><span>Live</span><b>${s.approved || 0}</b></div>
      <div class="stat"><span>Offers</span><b>${s.offers || 0}</b></div>
      <div class="stat"><span>Students</span><b>${s.students || 0}</b></div>
    </div>
    <div class="dash-split">
      <section>
        <div class="section-head"><h2>Waiting</h2><button class="btn btn-ghost btn-sm" data-view="admin-pending">Open queue</button></div>
        ${
          pending.length
            ? pending
                .map((l) =>
                  dashRow(
                    l.title,
                    `${l.seller?.name || ""} · ${when(l.preferredDate, l.preferredTime)}`,
                    `<button class="btn btn-ok btn-sm" data-approve="${l.id}">Review</button>`
                  )
                )
                .join("")
            : `<div class="empty card">No pending requests.</div>`
        }
      </section>
      <section>
        <div class="section-head"><h2>Recent</h2><button class="btn btn-ghost btn-sm" data-view="admin-all">Directory</button></div>
        ${
          latest.length
            ? latest.map((l) => dashRow(l.title, `${money(l.price)} · ${l.category}`, `<span class="badge ${l.status}">${l.status}</span>`)).join("")
            : `<div class="empty card">No listings yet.</div>`
        }
      </section>
    </div>`;
}

function dashRow(title, meta, extra) {
  return `<div class="dash-row"><div><b>${esc(title)}</b><div class="meta">${esc(meta)}</div></div><div>${extra}</div></div>`;
}

function homePage() {
  return session.role === "admin" ? adminDashboard() : studentDashboard();
}

function aboutPage() {
  return `
    <section class="hero">
      <div>
        <div class="kicker">About</div>
        <h1>A campus stall with a paper trail.</h1>
        <p>Listings stay hidden until an admin locks the hand-off. After that, buyers can save, enquire, or offer a lower price.</p>
      </div>
    </section>
    <div class="about-grid">
      <article class="card about-card">
        <div class="kicker">Safety</div>
        <h2>Public meetup, not a private chat deal.</h2>
        <p>Every live stall shows a place, date, and time chosen by the campus desk.</p>
      </article>
      <article class="card about-card">
        <div class="kicker">Trade</div>
        <h2>Firm price or open to offers.</h2>
        <p>Sellers choose. Accepting an offer updates the listed price and closes the other bids.</p>
      </article>
    </div>
    <div class="steps">
      <article class="card step"><span>01</span><h3>List</h3><p>Add a course code, photo, and whether the price can move.</p></article>
      <article class="card step"><span>02</span><h3>Approve</h3><p>Admin confirms the slot. You get an alert.</p></article>
      <article class="card step"><span>03</span><h3>Deal</h3><p>Buyers save it, message you, or send an offer.</p></article>
    </div>`;
}

function marketPage() {
  return `
    <div class="kicker">Marketplace</div>
    <h1>Approved stalls</h1>
    <p class="meta">Search by title, description, or course code. Sort by price when you are bargain hunting.</p>
    <div class="toolbar">
      <input class="search" id="search" placeholder="Search books, MA201, lamps..." value="${esc(filters.q)}" />
      <select id="category">
        <option>All</option>
        ${CATEGORIES.map((c) => `<option ${filters.category === c ? "selected" : ""}>${c}</option>`).join("")}
      </select>
      <select id="sort">
        <option value="newest" ${filters.sort === "newest" ? "selected" : ""}>Newest</option>
        <option value="price-asc" ${filters.sort === "price-asc" ? "selected" : ""}>Price: low</option>
        <option value="price-desc" ${filters.sort === "price-desc" ? "selected" : ""}>Price: high</option>
      </select>
      <input id="max" type="number" min="1" placeholder="Max ₹" value="${esc(filters.max)}" />
    </div>
    ${listings.length ? `<div class="grid">${listings.map(card).join("")}</div>` : `<div class="empty card">No live listings match that search.</div>`}`;
}

function card(item) {
  const cover = item.image ? `<img src="${esc(item.image)}" alt="" />` : ICONS[item.category] || "🎒";
  const heart =
    session.role === "student" && item.sellerId !== session.id && item.status === "approved"
      ? `<button class="icon-btn save-btn ${item.saved ? "on" : ""}" data-save="${item.id}" title="Save">${item.saved ? "♥" : "♡"}</button>`
      : "";
  return `
    <article class="card listing" data-open="${item.id}">
      ${heart}
      <div class="cover">${cover}</div>
      <div class="body">
        <div class="chips">
          <span class="badge approved">${esc(item.category)}</span>
          ${item.negotiable ? `<span class="badge pending">Negotiable</span>` : `<span class="badge firm">Firm</span>`}
          ${item.course ? `<span class="badge firm">${esc(item.course)}</span>` : ""}
        </div>
        <h3>${esc(item.title)}</h3>
        <div class="price">${money(item.price)}</div>
        <div class="meta">${esc(item.condition)} · ${esc(item.seller?.name || "Student")}${item.seller?.branch ? " · " + esc(item.seller.branch) : ""}</div>
        <div class="meta">${esc(item.meetup || "Meetup pending")} · ${esc(when(item.adminDate, item.adminTime))}</div>
      </div>
    </article>`;
}

function sellPage() {
  return `
    <div class="kicker">New listing</div>
    <h1>Put something on the stall</h1>
    <p class="meta">It stays hidden until admin locks a date, time, and place.</p>
    ${flashHtml()}
    <form id="sell-form" class="card" style="padding:22px;max-width:760px;margin-top:16px">
      <div class="field"><label>Title</label><input name="title" required placeholder="Calculus textbook, first year" /></div>
      <div class="row2">
        <div class="field">
          <label>Category</label>
          <select name="category">${CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select>
        </div>
        <div class="field"><label>Course code</label><input name="course" placeholder="CS101, optional" /></div>
      </div>
      <div class="row2">
        <div class="field"><label>Price (₹)</label><input name="price" type="number" min="1" required /></div>
        <div class="field">
          <label>Condition</label>
          <select name="condition"><option>Like new</option><option>Good</option><option>Fair</option></select>
        </div>
      </div>
      <label class="checkline"><input type="checkbox" name="negotiable" checked /> Open to offers below this price</label>
      <div class="field"><label>Meetup place</label><input name="meetup" required placeholder="Library steps, canteen, hostel lobby" /></div>
      <div class="row2">
        <div class="field"><label>Preferred date</label><input name="preferredDate" type="date" required /></div>
        <div class="field"><label>Preferred time</label><input name="preferredTime" type="time" required /></div>
      </div>
      <div class="field"><label>Photo (optional, under 500 KB)</label><input name="photo" type="file" accept="image/*" /></div>
      <div class="field"><label>Description</label><textarea name="description" rows="4" required></textarea></div>
      <button class="btn btn-primary">Send for approval</button>
    </form>`;
}

function minePage() {
  const inbox = interests.filter((i) => i.sellerId === session.id);
  return `
    <div class="kicker">Your stall</div>
    <h1>My listings</h1>
    <p class="meta">${inbox.length} enquiry message${inbox.length === 1 ? "" : "s"} on your items.</p>
    ${listingTable(listings, false)}`;
}

function savedPage() {
  return `
    <div class="kicker">Wishlist</div>
    <h1>Saved stalls</h1>
    <p class="meta">Only live listings stay useful. Sold items remain here so you can see they closed.</p>
    ${saved.length ? `<div class="grid" style="margin-top:16px">${saved.map(card).join("")}</div>` : `<div class="empty card" style="margin-top:16px">Nothing saved yet. Heart a listing on the market.</div>`}`;
}

function offersPage() {
  const incoming = offers.filter((o) => o.sellerId === session.id);
  const outgoing = offers.filter((o) => o.buyerId === session.id);
  const rows = session.role === "admin" ? offers : null;
  return `
    <div class="kicker">Negotiation</div>
    <h1>${session.role === "admin" ? "All offers" : "Price offers"}</h1>
    ${
      rows
        ? offerTable(rows, true)
        : `<div class="dash-split" style="margin-top:16px">
            <section>
              <div class="section-head"><h2>On your listings</h2></div>
              ${incoming.length ? offerTable(incoming, false) : `<div class="empty card">No offers yet.</div>`}
            </section>
            <section>
              <div class="section-head"><h2>You sent</h2></div>
              ${outgoing.length ? offerTable(outgoing, false) : `<div class="empty card">You have not offered on a listing.</div>`}
            </section>
          </div>`
    }`;
}

function offerTable(rows, admin) {
  return `
    <div class="table-wrap">
      <table class="table">
        <tr><th>Item</th><th>${admin ? "People" : "Who"}</th><th>Offer</th><th>Status</th><th></th></tr>
        ${rows
          .map((o) => {
            const who = admin
              ? `${esc(o.buyer?.name || "")} → ${esc(o.seller?.name || "")}`
              : esc(o.buyerId === session.id ? "You" : o.buyer?.name || "");
            const actions =
              !admin && o.sellerId === session.id && o.status === "pending"
                ? `<button class="btn btn-ok btn-sm" data-accept="${o.id}">Accept</button>
                   <button class="btn btn-bad btn-sm" data-decline="${o.id}">Decline</button>`
                : "";
            return `<tr>
              <td><b>${esc(o.listingTitle || "")}</b><div class="meta">Listed ${o.listingPrice ? money(o.listingPrice) : ""}</div></td>
              <td>${who}${o.message ? `<div class="meta">${esc(o.message)}</div>` : ""}</td>
              <td>${money(o.amount)}</td>
              <td><span class="badge ${o.status}">${o.status}</span></td>
              <td class="actions">${actions}</td>
            </tr>`;
          })
          .join("")}
      </table>
    </div>`;
}

function exchangePage() {
  const isAdmin = session.role === "admin";
  const pendingCount = exchanges.filter((x) => x.status === "pending").length;
  const acceptedCount = exchanges.filter((x) => x.status === "accepted").length;
  const declinedCount = exchanges.filter((x) => x.status === "declined").length;
  const incoming = exchanges.filter((x) => x.ownerId === session.id);
  const outgoing = exchanges.filter((x) => x.requesterId === session.id);

  const formHtml = isAdmin
    ? ""
    : `
      <form id="exchange-form" class="card exchange-form">
        <div class="section-head" style="margin-top:0">
          <div>
            <div class="kicker">New swap</div>
            <h2>Propose an exchange</h2>
          </div>
        </div>
        ${
          marketListings.length
            ? `<div class="row2">
                <div class="field">
                  <label>Item you want</label>
                  <select name="targetListingId" required>
                    ${marketListings
                      .map(
                        (l) =>
                          `<option value="${l.id}" ${exchangePresetTarget === l.id ? "selected" : ""}>${esc(l.title)} — ${money(l.price)} (${esc(l.seller?.name || "Student")})</option>`
                      )
                      .join("")}
                  </select>
                </div>
                <div class="field">
                  <label>Offer from your listings</label>
                  <select name="offeredListingId" id="offered-listing-select">
                    <option value="">Describe a different item below</option>
                    ${myListings
                      .filter((l) => l.status !== "sold")
                      .map((l) => `<option value="${l.id}">${esc(l.title)} — ${money(l.price)} (${esc(l.status)})</option>`)
                      .join("")}
                  </select>
                </div>
              </div>
              <div class="row2" id="custom-offer-fields">
                <div class="field"><label>Item you are offering</label><input name="offeredItem" placeholder="e.g. Physics HC Verma Vol 1" /></div>
                <div class="field">
                  <label>Category</label>
                  <select name="offeredCategory">${CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select>
                </div>
              </div>
              <div class="row2">
                <div class="field"><label>Cash top-up (₹, optional)</label><input name="cashDiff" type="number" min="0" value="0" placeholder="0 for straight swap" /></div>
                <div class="field"><label>Preferred meetup spot</label><input name="meetup" placeholder="Library steps, canteen, hostel lobby" /></div>
              </div>
              <div class="field"><label>Note for the owner</label><textarea name="message" rows="2" placeholder="Mention item condition or when you can meet."></textarea></div>
              <button class="btn btn-primary" style="width:auto">Send exchange request</button>`
            : `<p class="meta">There are no other approved listings to swap with right now. Check back after admin approves more stalls.</p>`
        }
      </form>`;

  return `
    <section class="hero">
      <div>
        <div class="kicker">Barter</div>
        <h1>${isAdmin ? "All campus exchanges" : "Item exchange"}</h1>
        <p>${isAdmin ? "Review active swap proposals between students and keep campus meetups organized." : "Trade a textbook, gadget, or hostel extra for another live listing — with an optional cash top-up."}</p>
      </div>
      ${isAdmin ? "" : `<button class="btn btn-accent" data-view="market">Browse market</button>`}
    </section>
    ${flashHtml()}
    <div class="stats">
      <div class="stat"><span>Pending</span><b>${pendingCount}</b></div>
      <div class="stat"><span>Accepted</span><b>${acceptedCount}</b></div>
      <div class="stat"><span>Declined</span><b>${declinedCount}</b></div>
      <div class="stat"><span>Total</span><b>${exchanges.length}</b></div>
    </div>
    ${formHtml}
    ${
      isAdmin
        ? exchangeTable(exchanges, true)
        : `<div class="dash-split" style="margin-top:16px">
            <section>
              <div class="section-head"><h2>Requests on your items</h2></div>
              ${incoming.length ? exchangeTable(incoming, false) : `<div class="empty card">No incoming swap requests yet.</div>`}
            </section>
            <section>
              <div class="section-head"><h2>Sent by you</h2></div>
              ${outgoing.length ? exchangeTable(outgoing, false) : `<div class="empty card">You have not proposed an exchange yet.</div>`}
            </section>
          </div>`
    }`;
}

function exchangeTable(rows, admin) {
  if (!rows.length) return `<div class="empty card" style="margin-top:16px">No exchanges yet.</div>`;
  return `
    <div class="table-wrap">
      <table class="table">
        <tr><th>Swap</th><th>${admin ? "People" : "With"}</th><th>Terms</th><th>Status</th><th></th></tr>
        ${rows
          .map((x) => {
            const who = admin
              ? `${esc(x.requester?.name || "")} ⇄ ${esc(x.owner?.name || "")}`
              : x.requesterId === session.id
              ? esc(x.owner?.name || "")
              : esc(x.requester?.name || "");
            const cashNote = x.cashDiff > 0 ? `+ ${money(x.cashDiff)} cash` : "Even swap";
            const actions = [];
            if (!admin && x.ownerId === session.id && x.status === "pending") {
              actions.push(`<button class="btn btn-ok btn-sm" data-ex-accept="${x.id}">Accept</button>`);
              actions.push(`<button class="btn btn-bad btn-sm" data-ex-decline="${x.id}">Decline</button>`);
            }
            if ((admin || x.requesterId === session.id) && (admin || x.status === "pending")) {
              actions.push(`<button class="btn btn-ghost btn-sm" data-ex-del="${x.id}">${admin ? "Delete" : "Cancel"}</button>`);
            }
            return `<tr>
              <td>
                <b>${esc(x.offeredTitle || "Item")}</b>
                <div class="meta">⇄ ${esc(x.targetTitle || "Listing")}</div>
                ${x.message ? `<div class="meta">${esc(x.message)}</div>` : ""}
              </td>
              <td>${who}${x.meetup ? `<div class="meta">${esc(x.meetup)}</div>` : ""}</td>
              <td>${esc(cashNote)}<div class="meta">${ago(x.createdAt)}</div></td>
              <td><span class="badge ${x.status}">${x.status}</span></td>
              <td class="actions">${actions.join("")}</td>
            </tr>`;
          })
          .join("")}
      </table>
    </div>`;
}

function inboxPage() {
  return `
    <div class="kicker">Messages</div>
    <h1>Enquiries</h1>
    ${
      interests.length
        ? `<div class="table-wrap" style="margin-top:16px"><table class="table">
            <tr><th>Item</th><th>From</th><th>Message</th></tr>
            ${interests
              .map(
                (i) => `<tr>
                  <td>${esc(i.listingTitle || "")}</td>
                  <td>${esc(i.buyer?.name || "")}<div class="meta">${esc(i.buyer?.hostel || "")}${i.buyer?.phone ? "<br>" + esc(i.buyer.phone) : ""}</div></td>
                  <td>${esc(i.message)}<div class="meta">${ago(i.createdAt)}</div></td>
                </tr>`
              )
              .join("")}
          </table></div>`
        : `<div class="empty card" style="margin-top:16px">No enquiries yet.</div>`
    }`;
}

function alertsPage() {
  return `
    <div class="section-head">
      <div><div class="kicker">Inbox</div><h1>Alerts</h1></div>
      ${unreadCount() ? `<button class="btn btn-ghost btn-sm" id="mark-read">Mark all read</button>` : ""}
    </div>
    <div class="card" style="margin-top:8px;overflow:hidden">
      ${
        notices.length
          ? notices
              .map(
                (n) => `<div class="notice ${n.read ? "" : "unread"}">
                  <div><b>${esc(n.text)}</b></div>
                  <time>${ago(n.createdAt)}</time>
                </div>`
              )
              .join("")
          : `<div class="empty">You are all caught up.</div>`
      }
    </div>`;
}

function profilePage() {
  return `
    <div class="kicker">Account</div>
    <h1>Profile</h1>
    ${flashHtml()}
    <div class="profile">
      <article class="card profile-card">
        <div class="avatar" style="width:56px;height:56px;font-size:1.4rem">${esc(session.name[0] || "U")}</div>
        <h2 style="margin-top:12px">${esc(session.name)}</h2>
        <p class="meta">${esc(session.email)}</p>
        <p class="meta" style="margin-top:8px">${esc(session.hostel)}${session.year ? " · Year " + esc(session.year) : ""}</p>
        <p style="margin-top:12px">${esc(session.bio || "Add a short note so buyers know who they are meeting.")}</p>
        <button class="btn btn-ghost btn-sm" data-view="about" style="margin-top:16px">How UniNook works</button>
      </article>
      <form id="profile-form" class="card" style="padding:22px">
        <div class="field"><label>Name</label><input name="name" required value="${esc(session.name)}" /></div>
        <div class="row2">
          <div class="field"><label>Hostel</label><input name="hostel" required value="${esc(session.hostel)}" /></div>
          <div class="field"><label>Phone</label><input name="phone" required value="${esc(session.phone)}" /></div>
        </div>
        <div class="row2">
          <div class="field"><label>Branch</label><input name="branch" value="${esc(session.branch || "")}" /></div>
          <div class="field"><label>Year</label><input name="year" value="${esc(session.year || "")}" /></div>
        </div>
        <div class="field"><label>Bio</label><textarea name="bio" rows="3" maxlength="240">${esc(session.bio || "")}</textarea></div>
        <button class="btn btn-primary">Save profile</button>
      </form>
    </div>
    ${
      session.role === "student"
        ? `<div class="card danger-zone">
            <div>
              <h3>Delete account</h3>
              <p class="meta">Permanently remove your student profile, listings, saved items, offers, and exchanges. This cannot be undone.</p>
            </div>
            <button type="button" class="btn btn-bad" id="delete-account-btn">Delete account</button>
          </div>`
        : ""
    }`;
}

function adminPending() {
  return `
    <div class="kicker">Desk</div>
    <h1>Pending approvals</h1>
    <div class="stats">
      <div class="stat"><span>Pending</span><b>${stats.pending || 0}</b></div>
      <div class="stat"><span>Live</span><b>${stats.approved || 0}</b></div>
      <div class="stat"><span>Sold</span><b>${stats.sold || 0}</b></div>
      <div class="stat"><span>Saves</span><b>${stats.saves || 0}</b></div>
    </div>
    ${listingTable(listings, true)}`;
}

function adminAll() {
  return `<div class="kicker">Directory</div><h1>All listings</h1>${listingTable(listings, true)}`;
}

function adminUsers() {
  return `
    <div class="kicker">People</div>
    <h1>Students</h1>
    ${flashHtml()}
    <div class="table-wrap" style="margin-top:16px">
      <table class="table">
        <tr><th>Name</th><th>Branch</th><th>Hostel</th><th>Phone</th><th>Listings</th><th>Offers</th><th></th></tr>
        ${students
          .map(
            (s) => `<tr>
              <td><b>${esc(s.name)}</b><div class="meta">${esc(s.email)}</div></td>
              <td>${esc(s.branch || "—")}${s.year ? `<div class="meta">Year ${esc(s.year)}</div>` : ""}</td>
              <td>${esc(s.hostel)}</td>
              <td>${esc(s.phone)}</td>
              <td>${s.listings}</td>
              <td>${s.offers}</td>
              <td class="actions"><button class="btn btn-bad btn-sm" data-del-student="${s.id}" data-student-name="${esc(s.name)}" data-student-email="${esc(s.email)}">Delete</button></td>
            </tr>`
          )
          .join("")}
      </table>
    </div>`;
}

function listingTable(items, admin) {
  if (!items.length) return `<div class="empty card" style="margin-top:16px">Nothing here yet.</div>`;
  return `
    <div class="table-wrap" style="margin-top:16px">
      <table class="table">
        <tr><th>Item</th><th>Seller</th><th>Slot</th><th>Status</th><th></th></tr>
        ${items
          .map((l) => {
            const canDelete = (!admin && l.status !== "approved") || (admin && l.status !== "approved");
            return `<tr>
              <td><b>${esc(l.title)}</b>
                <div class="meta">${esc(l.category)}${l.course ? " · " + esc(l.course) : ""} · ${money(l.price)} · ${esc(l.condition)}</div>
                <div class="meta">${l.negotiable ? "Negotiable" : "Firm price"} · ${l.views || 0} views · ${l.pendingOffers || 0} open offers</div>
                <div class="meta">${esc(l.description)}</div></td>
              <td>${esc(l.seller?.name || "")}<div class="meta">${esc(l.seller?.hostel || "")}</div></td>
              <td>${esc(when(l.preferredDate, l.preferredTime))}<div class="meta">${esc(l.meetup || "")}</div>
                ${l.adminDate ? `<div class="meta">Approved: ${esc(when(l.adminDate, l.adminTime))}</div>` : ""}
                ${l.adminNote ? `<div class="meta">${esc(l.adminNote)}</div>` : ""}</td>
              <td><span class="badge ${l.status}">${l.status}</span></td>
              <td class="actions">
                ${admin && l.status === "pending" ? `<button class="btn btn-ok btn-sm" data-approve="${l.id}">Review</button><button class="btn btn-bad btn-sm" data-reject="${l.id}">Reject</button>` : ""}
                ${!admin && l.status === "approved" ? `<button class="btn btn-accent btn-sm" data-sold="${l.id}">Mark sold</button>` : ""}
                ${canDelete ? `<button class="btn btn-ghost btn-sm" data-del="${l.id}">Delete</button>` : ""}
              </td>
            </tr>`;
          })
          .join("")}
      </table>
    </div>`;
}

function modalHtml() {
  if (!modal) return "";
  if (modal.type === "delete-account") {
    return `
      <div class="modal-back">
        <div class="modal">
          <h2>Delete your account?</h2>
          <p class="meta" style="margin-top:8px">This will permanently delete <b>${esc(session.email)}</b> along with your listings, saved items, enquiries, offers, and exchange requests.</p>
          <div class="actions" style="margin-top:18px">
            <button type="button" class="btn btn-bad" id="confirm-delete-account">Yes, delete account</button>
            <button type="button" class="btn btn-ghost" id="close-modal">Cancel</button>
          </div>
        </div>
      </div>`;
  }
  if (modal.type === "delete-student") {
    return `
      <div class="modal-back">
        <div class="modal">
          <h2>Delete student?</h2>
          <p class="meta" style="margin-top:8px">This will permanently remove <b>${esc(modal.name)}</b> (${esc(modal.email)}) along with their listings, saved items, enquiries, offers, and exchange requests.</p>
          <div class="actions" style="margin-top:18px">
            <button type="button" class="btn btn-bad" id="confirm-delete-student">Yes, delete student</button>
            <button type="button" class="btn btn-ghost" id="close-modal">Cancel</button>
          </div>
        </div>
      </div>`;
  }
  if (modal.type === "approve") {
    const item =
      listings.find((l) => l.id === modal.id) ||
      (dashboard.pending || []).find((l) => l.id === modal.id) ||
      (dashboard.latest || []).find((l) => l.id === modal.id);
    if (!item) return "";
    return `
      <div class="modal-back">
        <div class="modal">
          <h2>Approve stall</h2>
          <p class="meta">${esc(item.title)} · asked for ${esc(when(item.preferredDate, item.preferredTime))}</p>
          <form id="approve-form">
            <div class="field"><label>Meetup place</label><input name="meetup" required value="${esc(item.meetup || "")}" /></div>
            <div class="row2">
              <div class="field"><label>Approved date</label><input name="adminDate" type="date" required value="${esc(item.preferredDate || "")}" /></div>
              <div class="field"><label>Approved time</label><input name="adminTime" type="time" required value="${esc(item.preferredTime || "")}" /></div>
            </div>
            <div class="field"><label>Note</label><textarea name="adminNote" rows="3" placeholder="Bring ID. Meet at the library notice board."></textarea></div>
            <div class="actions">
              <button class="btn btn-ok" style="width:auto">Approve and publish</button>
              <button type="button" class="btn btn-ghost" id="close-modal">Cancel</button>
            </div>
          </form>
        </div>
      </div>`;
  }
  const item = modal.item;
  if (!item) return "";
  const cover = item.image
    ? `<img src="${esc(item.image)}" alt="" style="width:100%;height:220px;object-fit:cover;border-radius:16px" />`
    : "";
  const canDeal = session.role === "student" && item.sellerId !== session.id && item.status === "approved";
  return `
    <div class="modal-back">
      <div class="modal">
        ${cover}
        <div class="chips" style="margin-top:12px">
          <span class="badge approved">${esc(item.category)}</span>
          ${item.negotiable ? `<span class="badge pending">Negotiable</span>` : `<span class="badge firm">Firm price</span>`}
          ${item.course ? `<span class="badge firm">${esc(item.course)}</span>` : ""}
        </div>
        <h2>${esc(item.title)}</h2>
        <p class="price">${money(item.price)}</p>
        <p>${esc(item.description)}</p>
        <p class="meta" style="margin-top:8px">${esc(item.condition)} · ${esc(item.seller?.name || "")} · ${esc(item.seller?.hostel || "")}${item.seller?.branch ? " · " + esc(item.seller.branch) : ""}</p>
        <p class="meta">Meetup ${esc(item.meetup || "pending")} · ${esc(when(item.adminDate || item.preferredDate, item.adminTime || item.preferredTime))}</p>
        ${item.adminNote ? `<p class="meta">${esc(item.adminNote)}</p>` : ""}
        <p class="meta">${item.views || 0} views</p>
        ${
          canDeal
            ? `<div class="split-form">
                <form id="interest-form">
                  <div class="field"><label>Message the seller</label><textarea name="message" rows="4" required placeholder="Is this still available at the approved time?"></textarea></div>
                  <button class="btn btn-primary">Send enquiry</button>
                </form>
                ${
                  item.negotiable
                    ? `<form id="offer-form">
                        <div class="field"><label>Your offer (₹)</label><input name="amount" type="number" min="1" max="${Number(item.price) - 1}" required placeholder="Below ${item.price}" /></div>
                        <div class="field"><label>Note</label><textarea name="message" rows="2" placeholder="I can meet today."></textarea></div>
                        ${item.myOffer ? `<p class="meta">Your current offer: ${money(item.myOffer.amount)} (${esc(item.myOffer.status)})</p>` : ""}
                        <button class="btn btn-accent" style="width:100%">Send offer</button>
                      </form>`
                    : `<p class="meta">This price is firm. Message the seller if you want it.</p>`
                }
              </div>
              <div class="actions" style="margin-top:12px">
                <button class="btn btn-ghost btn-sm" data-save="${item.id}">${item.saved ? "Unsave" : "Save"}</button>
                <button class="btn btn-ghost btn-sm" data-exchange="${item.id}">Propose exchange</button>
                <button type="button" class="btn btn-ghost btn-sm" id="close-modal">Close</button>
              </div>`
            : `<div class="actions" style="margin-top:16px"><button class="btn btn-ghost" id="close-modal">Close</button></div>`
        }
      </div>
    </div>`;
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve("");
    if (file.size > 500000) return reject(new Error("Use a photo smaller than 500 KB."));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read photo."));
    reader.readAsDataURL(file);
  });
}

function bind() {
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.onclick = () => {
      authTab = b.dataset.tab;
      forgotState = { step: 1, email: "", role: "student", demoCode: "" };
      flash = "";
      render();
    };
  });

  const openForgot = document.getElementById("open-forgot");
  if (openForgot) {
    openForgot.onclick = () => {
      const emailInput = document.querySelector("#login-form input[name='email']");
      const roleSelect = document.querySelector("#login-form select[name='role']");
      forgotState = {
        step: 1,
        email: emailInput ? emailInput.value : "",
        role: roleSelect ? roleSelect.value : "student",
        demoCode: "",
      };
      authTab = "forgot";
      flash = "";
      render();
    };
  }

  const backToLogin = document.getElementById("back-to-login");
  if (backToLogin) {
    backToLogin.onclick = () => {
      authTab = "login";
      forgotState = { step: 1, email: "", role: "student", demoCode: "" };
      flash = "";
      render();
    };
  }

  const forgotFormEl = document.getElementById("forgot-form");
  if (forgotFormEl) {
    forgotFormEl.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(forgotFormEl);
      const email = String(fd.get("email") || "").trim();
      const role = String(fd.get("role") || "student");
      try {
        const data = await api("/api/auth/forgot", {
          method: "POST",
          body: JSON.stringify({ email, role }),
        });
        forgotState = { step: 2, email, role, demoCode: data.demoCode || "" };
        flash = { type: "ok", text: "Reset code generated. Enter it below with your new password." };
        render();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  const resetFormEl = document.getElementById("reset-form");
  if (resetFormEl) {
    resetFormEl.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(resetFormEl);
      const code = String(fd.get("code") || "").trim();
      const password = String(fd.get("password") || "");
      const confirm = String(fd.get("confirm") || "");
      if (password !== confirm) {
        flash = { type: "error", text: "Passwords do not match." };
        return render();
      }
      try {
        await api("/api/auth/reset", {
          method: "POST",
          body: JSON.stringify({
            email: forgotState.email,
            role: forgotState.role,
            code,
            password,
          }),
        });
        authTab = "login";
        forgotState = { step: 1, email: "", role: "student", demoCode: "" };
        flash = { type: "ok", text: "Password updated. Log in with your new password." };
        render();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  const login = document.getElementById("login-form");
  if (login) {
    login.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(login);
      try {
        const data = await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({
            email: fd.get("email"),
            password: fd.get("password"),
            role: fd.get("role"),
          }),
        });
        setToken(data.token);
        session = data.user;
        flash = "";
        view = "home";
        await refresh();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  const register = document.getElementById("register-form");
  if (register) {
    register.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(register);
      try {
        const data = await api("/api/auth/register", {
          method: "POST",
          body: JSON.stringify(Object.fromEntries(fd.entries())),
        });
        setToken(data.token);
        session = data.user;
        view = "sell";
        flash = { type: "ok", text: "Account ready. List your first item." };
        notices = [];
        render();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  document.querySelectorAll("[data-view]").forEach((b) => {
    b.onclick = async () => {
      view = b.dataset.view;
      flash = "";
      modal = null;
      await refresh();
    };
  });

  const logout = document.getElementById("logout");
  if (logout) {
    logout.onclick = async () => {
      try {
        await api("/api/auth/logout", { method: "POST" });
      } catch {}
      setToken("");
      session = null;
      view = "auth";
      flash = "";
      render();
    };
  }

  const search = document.getElementById("search");
  if (search) {
    search.onkeydown = async (e) => {
      if (e.key === "Enter") {
        filters.q = search.value;
        await refresh();
      }
    };
  }
  const category = document.getElementById("category");
  if (category) {
    category.onchange = async () => {
      filters.category = category.value;
      await refresh();
    };
  }
  const sort = document.getElementById("sort");
  if (sort) {
    sort.onchange = async () => {
      filters.sort = sort.value;
      await refresh();
    };
  }
  const max = document.getElementById("max");
  if (max) {
    max.onchange = async () => {
      filters.max = max.value;
      await refresh();
    };
  }

  const sell = document.getElementById("sell-form");
  if (sell) {
    sell.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(sell);
      try {
        const image = await readImage(fd.get("photo"));
        await api("/api/listings", {
          method: "POST",
          body: JSON.stringify({
            title: fd.get("title"),
            category: fd.get("category"),
            course: fd.get("course"),
            price: Number(fd.get("price")),
            condition: fd.get("condition"),
            negotiable: fd.get("negotiable") === "on",
            meetup: fd.get("meetup"),
            preferredDate: fd.get("preferredDate"),
            preferredTime: fd.get("preferredTime"),
            description: fd.get("description"),
            image,
          }),
        });
        view = "mine";
        flash = { type: "ok", text: "Sent to admin. You will get an alert when it goes live." };
        await refresh();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  const profile = document.getElementById("profile-form");
  if (profile) {
    profile.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(profile);
      try {
        const data = await api("/api/auth/me", {
          method: "PATCH",
          body: JSON.stringify(Object.fromEntries(fd.entries())),
        });
        session = data.user;
        flash = { type: "ok", text: "Profile saved." };
        render();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  const deleteAccountBtn = document.getElementById("delete-account-btn");
  if (deleteAccountBtn) {
    deleteAccountBtn.onclick = () => {
      modal = { type: "delete-account" };
      render();
    };
  }

  const confirmDeleteAccount = document.getElementById("confirm-delete-account");
  if (confirmDeleteAccount) {
    confirmDeleteAccount.onclick = async () => {
      try {
        await api("/api/auth/me", { method: "DELETE" });
        setToken("");
        session = null;
        modal = null;
        view = "auth";
        authTab = "login";
        flash = { type: "ok", text: "Your account has been deleted." };
        render();
      } catch (err) {
        modal = null;
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  document.querySelectorAll("[data-open]").forEach((el) => {
    el.onclick = async (e) => {
      if (e.target.closest("[data-save]")) return;
      try {
        const item = await api("/api/listings/" + el.dataset.open);
        modal = { type: "detail", item };
        render();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  });

  document.querySelectorAll("[data-save]").forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      try {
        await api("/api/listings/" + b.dataset.save + "/save", { method: "POST" });
        if (modal?.item?.id === b.dataset.save) {
          modal.item = await api("/api/listings/" + b.dataset.save);
        }
        await refresh();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  });

  document.querySelectorAll("[data-approve]").forEach((b) => {
    b.onclick = () => {
      modal = { type: "approve", id: b.dataset.approve };
      render();
    };
  });
  document.querySelectorAll("[data-reject]").forEach((b) => {
    b.onclick = async () => {
      await api("/api/listings/" + b.dataset.reject + "/reject", {
        method: "POST",
        body: JSON.stringify({ adminNote: "Rejected by admin." }),
      });
      await refresh();
    };
  });
  document.querySelectorAll("[data-sold]").forEach((b) => {
    b.onclick = async () => {
      await api("/api/listings/" + b.dataset.sold + "/sold", { method: "POST" });
      await refresh();
    };
  });
  document.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = async () => {
      await api("/api/listings/" + b.dataset.del, { method: "DELETE" });
      await refresh();
    };
  });
  document.querySelectorAll("[data-accept]").forEach((b) => {
    b.onclick = async () => {
      await api("/api/offers/" + b.dataset.accept + "/accept", { method: "POST" });
      flash = { type: "ok", text: "Offer accepted. The listed price is now the agreed amount." };
      await refresh();
    };
  });
  document.querySelectorAll("[data-decline]").forEach((b) => {
    b.onclick = async () => {
      await api("/api/offers/" + b.dataset.decline + "/decline", { method: "POST" });
      await refresh();
    };
  });

  document.querySelectorAll("[data-exchange]").forEach((b) => {
    b.onclick = async () => {
      exchangePresetTarget = b.dataset.exchange;
      modal = null;
      view = "exchange";
      flash = "";
      await refresh();
    };
  });

  const offeredSelect = document.getElementById("offered-listing-select");
  const customOfferFields = document.getElementById("custom-offer-fields");
  if (offeredSelect && customOfferFields) {
    const syncCustomFields = () => {
      customOfferFields.style.display = offeredSelect.value ? "none" : "grid";
    };
    offeredSelect.onchange = syncCustomFields;
    syncCustomFields();
  }

  const exchangeForm = document.getElementById("exchange-form");
  if (exchangeForm) {
    exchangeForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(exchangeForm);
      try {
        await api("/api/exchanges", {
          method: "POST",
          body: JSON.stringify({
            targetListingId: fd.get("targetListingId"),
            offeredListingId: fd.get("offeredListingId"),
            offeredItem: fd.get("offeredItem"),
            offeredCategory: fd.get("offeredCategory"),
            cashDiff: Number(fd.get("cashDiff") || 0),
            meetup: fd.get("meetup"),
            message: fd.get("message"),
          }),
        });
        exchangePresetTarget = "";
        flash = { type: "ok", text: "Exchange request sent to the owner." };
        await refresh();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  document.querySelectorAll("[data-ex-accept]").forEach((b) => {
    b.onclick = async () => {
      try {
        await api("/api/exchanges/" + b.dataset.exAccept + "/accept", { method: "POST" });
        flash = { type: "ok", text: "Exchange accepted. The requester has been notified." };
        await refresh();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  });
  document.querySelectorAll("[data-ex-decline]").forEach((b) => {
    b.onclick = async () => {
      await api("/api/exchanges/" + b.dataset.exDecline + "/decline", { method: "POST" });
      await refresh();
    };
  });
  document.querySelectorAll("[data-ex-del]").forEach((b) => {
    b.onclick = async () => {
      await api("/api/exchanges/" + b.dataset.exDel, { method: "DELETE" });
      await refresh();
    };
  });

  document.querySelectorAll("[data-del-student]").forEach((b) => {
    b.onclick = () => {
      modal = {
        type: "delete-student",
        id: b.dataset.delStudent,
        name: b.dataset.studentName,
        email: b.dataset.studentEmail,
      };
      render();
    };
  });

  const confirmDeleteStudent = document.getElementById("confirm-delete-student");
  if (confirmDeleteStudent) {
    confirmDeleteStudent.onclick = async () => {
      try {
        await api("/api/admin/users/" + modal.id, { method: "DELETE" });
        const removedName = modal.name;
        modal = null;
        flash = { type: "ok", text: removedName + " has been removed." };
        await refresh();
      } catch (err) {
        modal = null;
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  const close = document.getElementById("close-modal");
  if (close) {
    close.onclick = () => {
      modal = null;
      render();
    };
  }
  document.querySelectorAll(".modal-back").forEach((back) => {
    back.onclick = (e) => {
      if (e.target === back) {
        modal = null;
        render();
      }
    };
  });

  const approve = document.getElementById("approve-form");
  if (approve) {
    approve.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(approve);
      await api("/api/listings/" + modal.id + "/approve", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(fd.entries())),
      });
      modal = null;
      view = "admin-all";
      flash = { type: "ok", text: "Published. The seller has an alert." };
      await refresh();
    };
  }

  const interest = document.getElementById("interest-form");
  if (interest) {
    interest.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(interest);
      try {
        await api("/api/listings/" + modal.item.id + "/interest", {
          method: "POST",
          body: JSON.stringify({ message: fd.get("message") }),
        });
        modal = null;
        view = "inbox";
        flash = { type: "ok", text: "Enquiry sent." };
        await refresh();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  const offer = document.getElementById("offer-form");
  if (offer) {
    offer.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(offer);
      try {
        await api("/api/listings/" + modal.item.id + "/offers", {
          method: "POST",
          body: JSON.stringify({ amount: Number(fd.get("amount")), message: fd.get("message") }),
        });
        modal = null;
        view = "offers";
        flash = { type: "ok", text: "Offer sent to the seller." };
        await refresh();
      } catch (err) {
        flash = { type: "error", text: err.message };
        render();
      }
    };
  }

  const mark = document.getElementById("mark-read");
  if (mark) {
    mark.onclick = async () => {
      await api("/api/notifications/read", { method: "POST" });
      await refresh();
    };
  }
}

boot();
