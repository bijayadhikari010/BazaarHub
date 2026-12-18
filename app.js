import {
  db,
  auth,
  storage,
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  ref,
  uploadBytes,
  getDownloadURL
} from "./firebase-config.js";

const DEFAULT_IMG = "https://bijayadhikari010.github.io/BazaarHub/logo.jpg";
const DEFAULT_PHONE = "9764504195";
const SAVED_KEY = "bh_saved_ads_v1";

// नेपालका सबै ७७ जिल्ला (प्रदेशगत रूपमा क्रमबद्ध)
const DISTRICTS_77 = [
  "All Nepal",
  // कोशी प्रदेश (14)
  "Taplejung", "Panchthar", "Ilam", "Jhapa", "Morang", "Sunsari", "Dhankuta",
  "Terhathum", "Sankhuwasabha", "Bhojpur", "Solukhumbu", "Okhaldhunga", "Khotang", "Udayapur",
  // मधेश प्रदेश (8)
  "Saptari", "Siraha", "Dhanusha", "Mahottari", "Sarlahi", "Rautahat", "Bara", "Parsa",
  // बागमती प्रदेश (13)
  "Dolakha", "Ramechhap", "Sindhuli", "Kavrepalanchok", "Bhaktapur", "Lalitpur",
  "Kathmandu", "Rasuwa", "Dhading", "Nuwakot", "Makwanpur", "Chitwan", "Sindhupalchok",
  // गण्डकी प्रदेश (11)
  "Gorkha", "Manang", "Mustang", "Myagdi", "Kaski (Pokhara)", "Lamjung",
  "Tanahun", "Nawalpur", "Syangja", "Parbat", "Baglung",
  // लुम्बिनी प्रदेश (12)
  "Rukum East", "Rolpa", "Pyuthan", "Gulmi", "Arghakhanchi", "Palpa",
  "Nawalparasi West", "Rupandehi", "Kapilvastu", "Dang", "Banke", "Bardiya",
  // कर्णाली प्रदेश (10)
  "Dolpa", "Mugu", "Humla", "Jumla", "Kalikot", "Dailekh",
  "Jajarkot", "Rukum West", "Salyan", "Surkhet",
  // सुदूरपश्चिम प्रदेश (9)
  "Bajura", "Bajhang", "Darchula", "Baitadi", "Dadeldhura",
  "Kanchanpur", "Kailali", "Doti", "Achham"
];

const OFFER_CHIPS = [500, 1000, 2500, 5000, 10000, 25000];

const state = {
  ads: [],
  activeCat: "All",
  search: "",
  district: "All Nepal",
  sort: "featured",
  minPrice: null,
  maxPrice: null,
  selectedAd: null,
  selectedPhotoFile: null,
  selectedPhotoDataUrl: "",
  threads: [],
  activeThreadId: null,
  chatFilter: "ALL",
  offerAmount: 1000,
  myTab: "ALL_MY",
  currentUser: null,
  reviews: [],
  reports: []
};

const $ = (id) => document.getElementById(id);

function toast(msg) {
  const el = $("bhToast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function formatPrice(v) {
  const n = Number(v || 0);
  return n > 0 ? `NPR ${n.toLocaleString("en-IN")}` : "मूल्य छलफलमा";
}

function getSavedIds() {
  try {
    const arr = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

function toggleSaved(id) {
  const key = String(id);
  const cur = getSavedIds();
  const next = cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key];
  localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  renderAds();
  renderMyAds();
  syncDetailHeart();
}

function syncDetailHeart() {
  const btn = $("detailHeartBtn");
  if (!btn || !state.selectedAd) return;
  btn.textContent = getSavedIds().includes(String(state.selectedAd.id)) ? "❤️" : "🤍";
}

function showView(viewId) {
  const views = [
    "homeView", "economyView", "detailScreen", "chatsView", "myAdsView",
    "myOrdersView", "accountView", "ownerVaultView", "securityLogsView", "helpSupportView"
  ];
  views.forEach((id) => {
    const el = $(id);
    if (el) el.style.display = id === viewId ? "block" : "none";
  });

  const isDetail = viewId === "detailScreen";
  if ($("bhMainHeader")) $("bhMainHeader").style.display = isDetail ? "none" : "block";
  if ($("bhCleanPageBar")) $("bhCleanPageBar").style.display = "none";

  document.querySelectorAll(".bh-nav-btn").forEach((b) => b.classList.remove("active"));
  if (viewId === "homeView") $("navHome")?.classList.add("active");
  if (viewId === "chatsView") $("navChats")?.classList.add("active");
  if (viewId === "myAdsView") $("navMyAds")?.classList.add("active");
  if (viewId === "accountView") $("navAccount")?.classList.add("active");

  if (viewId === "myAdsView") renderMyAds();
  if (viewId === "accountView") renderAccount();
  if (viewId === "chatsView") renderChatThreads();
  if (viewId === "securityLogsView") renderSecurityLogs();
}

function openModal(id) { $(id)?.classList.add("open"); }
function closeModal(id) { $(id)?.classList.remove("open"); }

function populateDistricts77() {
  const locSel = $("locationSelect");
  const newDist = $("newDistrict");

  if (locSel) {
    locSel.innerHTML = DISTRICTS_77
      .map((d) => `<option value="${d}">${d === "All Nepal" ? "🇳🇵 All Nepal (77)" : d}</option>`)
      .join("");
  }

  if (newDist) {
    const only77 = DISTRICTS_77.filter((d) => d !== "All Nepal");
    newDist.innerHTML = only77
      .map((d) => `<option value="${d}">${d}</option>`)
      .join("");
    newDist.value = "Kaski (Pokhara)";
  }
}

function getFilteredAds() {
  return state.ads
    .filter((ad) => {
      if (state.activeCat !== "All" && ad.category !== state.activeCat) return false;
      if (state.district !== "All Nepal" && (ad.district || "") !== state.district) return false;
      const price = Number(ad.price || 0);
      if (state.minPrice !== null && price < state.minPrice) return false;
      if (state.maxPrice !== null && price > state.maxPrice) return false;
      if (state.search) {
        const q = state.search.toLowerCase();
        const hay = `${ad.title || ""} ${ad.category || ""} ${ad.district || ""} ${ad.place || ""} ${ad.desc || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (state.sort === "low") return Number(a.price || 0) - Number(b.price || 0);
      if (state.sort === "high") return Number(b.price || 0) - Number(a.price || 0);
      const ba = a.boosted || a.featured ? 1 : 0;
      const bb = b.boosted || b.featured ? 1 : 0;
      if (bb !== ba) return bb - ba;
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
}

function adCardHtml(ad) {
  const saved = getSavedIds().includes(String(ad.id));
  const img = ad.img || DEFAULT_IMG;
  const badge = (ad.boosted || ad.featured) ? `<span class="featured-tag">FEATURED</span>` : "";
  const sold = ad.sold ? `<span class="sold-tag">SOLD</span>` : "";
  const isOwner = state.currentUser && ad.ownerUid === state.currentUser.uid;

  return `
    <article class="fresh-card ${ad.boosted ? "boosted-card" : ""} ${ad.sold ? "sold-card" : ""}" data-ad-id="${ad.id}">
      <div class="fresh-thumb-wrap" data-open-detail="${ad.id}">
        <img class="fresh-thumb-img" src="${img}" onerror="this.src='${DEFAULT_IMG}'" alt="${ad.title || ""}" />
        ${badge}
        ${sold}
        <button type="button" class="heart-btn" data-save-id="${ad.id}" title="मनपर्ने">${saved ? "❤️" : "🤍"}</button>
      </div>
      <div class="fresh-body" data-open-detail="${ad.id}">
        <div class="fresh-price">${formatPrice(ad.price)}</div>
        <div class="fresh-title">${ad.title || "विज्ञापन"}</div>
        <div class="fresh-loc">📍 ${[ad.place, ad.district].filter(Boolean).join(", ") || "Nepal"}</div>
      </div>
      <div class="fresh-card-foot">
        <span>${ad.category || ""}</span>
        ${isOwner ? `
          <div style="display:flex;gap:4px;">
            <button type="button" class="mini-sold-btn" data-sold-id="${ad.id}">${ad.sold ? "Active" : "Sold"}</button>
            <button type="button" class="mini-del-btn" data-del-id="${ad.id}">मेटाउनुहोस्</button>
          </div>
        ` : ""}
      </div>
    </article>
  `;
}

function bindCardActions(container) {
  if (!container) return;
  container.querySelectorAll("[data-open-detail]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-save-id]")) return;
      const ad = state.ads.find((x) => String(x.id) === el.dataset.openDetail);
      if (ad) openAdDetail(ad);
    });
  });
  container.querySelectorAll("[data-save-id]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleSaved(btn.dataset.saveId);
    });
  });
  container.querySelectorAll("[data-del-id]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!confirm("यो विज्ञापन मेटाउने?")) return;
      try {
        await deleteDoc(doc(db, "ads", btn.dataset.delId));
        toast("विज्ञापन मेटियो।");
      } catch (err) {
        toast("मेटाउन सकिएन: " + err.message);
      }
    });
  });
  container.querySelectorAll("[data-sold-id]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const ad = state.ads.find((x) => String(x.id) === btn.dataset.soldId);
      if (!ad) return;
      try {
        await updateDoc(doc(db, "ads", ad.id), { sold: !ad.sold });
        toast(ad.sold ? "फेरि Active भयो।" : "SOLD चिन्ह लाग्यो।");
      } catch (err) {
        toast("अपडेट भएन: " + err.message);
      }
    });
  });
}

function renderAds() {
  const grid = $("freshGrid");
  const list = getFilteredAds();
  if ($("filteredCountPill")) $("filteredCountPill").textContent = `${list.length} विज्ञापन`;
  if ($("recLocSubtitle")) {
    $("recLocSubtitle").textContent = state.district === "All Nepal" ? "77 Districts, Nepal" : `${state.district}, Nepal`;
  }
  if (!grid) return;
  if (!list.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;padding:18px;text-align:center;color:var(--muted);">कुनै विज्ञापन भेटिएन।</div>`;
    return;
  }
  grid.innerHTML = list.map(adCardHtml).join("");
  bindCardActions(grid);
}

function renderMyAds() {
  const grid = $("myAdsGrid");
  if (!grid) return;
  const savedIds = getSavedIds();
  let list = state.ads;
  if (state.myTab === "SAVED") list = state.ads.filter((a) => savedIds.includes(String(a.id)));
  else if (state.myTab === "FEATURED") list = state.ads.filter((a) => a.featured || a.boosted);
  else if (state.currentUser) list = state.ads.filter((a) => a.ownerUid === state.currentUser.uid);

  if (!list.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;padding:16px;text-align:center;color:var(--muted);">यहाँ कुनै विज्ञापन छैन।</div>`;
    return;
  }
  grid.innerHTML = list.map(adCardHtml).join("");
  bindCardActions(grid);
}

function openAdDetail(ad) {
  state.selectedAd = ad;
  showView("detailScreen");

  const title = ad.title || "विज्ञापन";
  const phone = ad.phone || ad.contactPhone || DEFAULT_PHONE;
  const seller = ad.sellerName || "Bijay Adhikari";
  const loc = [ad.place, ad.district, "Nepal"].filter(Boolean).join(", ");

  $("detailTopTitle").textContent = title;
  $("detailTitleText").textContent = title;
  $("detailPriceText").textContent = formatPrice(ad.price);
  $("detailHeroImg").src = ad.img || DEFAULT_IMG;
  $("detailFeaturedBadge").style.display = (ad.featured || ad.boosted) ? "inline-block" : "none";
  $("detailLocText").textContent = `📍 ${loc}`;
  $("detailExactAddrText").textContent = loc;
  $("detailDistanceText").textContent = `वर्ग: ${ad.category || "सामान्य"}`;
  $("detailOpenMapLink").href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc)}`;
  $("detailDescText").textContent = ad.desc || "विवरण उपलब्ध छैन।";
  $("sellerNameText").textContent = seller;
  $("sellerPhoneText").textContent = phone;
  $("detailAdIdText").textContent = `AD ID: ${ad.id}`;
  $("detailCallLink").href = `tel:${phone}`;

  const waDigits = phone.replace(/\D/g, "").replace(/^0/, "977");
  const waFinal = waDigits.startsWith("977") ? waDigits : `977${waDigits}`;
  $("detailActionLinks").innerHTML = `
    <a class="btn-wa-seller" href="https://wa.me/${waFinal}?text=${encodeURIComponent(`नमस्ते ${seller}, "${title}" बारे बुझ्न खोजेको।`)}" target="_blank" rel="noopener">💬 WhatsApp</a>
  `;

  $("detailDynamicRows").innerHTML = `
    <div class="info-row"><span>वर्ग</span><strong>${ad.category || "-"}</strong></div>
    <div class="info-row"><span>जिल्ला</span><strong>${ad.district || "-"}</strong></div>
    <div class="info-row"><span>ठाउँ</span><strong>${ad.place || "-"}</strong></div>
    <div class="info-row"><span>अवस्था</span><strong>${ad.sold ? "SOLD" : "उपलब्ध"}</strong></div>
  `;

  $("landCalcSection").style.display = ad.category === "Properties" ? "block" : "none";
  syncDetailHeart();
  renderReviewsForAd(ad.id);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderReviewsForAd(adId) {
  const box = $("sellerReviewsList");
  if (!box) return;
  const rows = state.reviews.filter((r) => String(r.adId) === String(adId));
  if (!rows.length) {
    box.innerHTML = `<div style="font-size:0.76rem;color:var(--muted);margin-top:6px;">अझै समीक्षा छैन।</div>`;
    return;
  }
  box.innerHTML = rows.map((r) => `
    <div class="review-card-item">
      <strong>${"★".repeat(Number(r.stars || 5))}</strong> • <span>${r.author || "प्रयोगकर्ता"}</span>
      <div style="margin-top:3px;">${r.comment || ""}</div>
    </div>
  `).join("");
}

function renderAccount() {
  const box = $("accountSummaryBox");
  if (!box) return;
  const u = state.currentUser;
  box.innerHTML = `
    <div class="bh-acc-top-header">
      <div class="bh-acc-top-title">खाता (Account)</div>
      <button type="button" class="bh-acc-edit-link" id="accAuthActionBtn">${u ? "लगआउट" : "लगइन / साइन अप"}</button>
    </div>
    <div class="bh-acc-name-box">
      <img class="bh-acc-avatar" src="${DEFAULT_IMG}" alt="Avatar" />
      <div>
        <div class="bh-acc-fullname">${u ? (u.displayName || u.email) : "Guest User"}</div>
        <div class="bh-acc-meta">${u ? u.email : "साइन इन नभएको"}</div>
      </div>
    </div>
    <div class="bh-acc-list">
      <button type="button" class="bh-acc-row" id="accOpenMyAdsBtn">
        <div class="bh-acc-row-left"><span class="bh-acc-icon">📄</span><div><div class="bh-acc-title">मेरा विज्ञापन र मनपर्ने</div></div></div>
        <span class="bh-chevron">›</span>
      </button>
      <button type="button" class="bh-acc-row" id="accOpenPromoBtn">
        <div class="bh-acc-row-left"><span class="bh-acc-icon">🚀</span><div><div class="bh-acc-title">Promote / Boost</div></div></div>
        <span class="bh-chevron">›</span>
      </button>
      <button type="button" class="bh-acc-row" id="accOpenLogsBtn">
        <div class="bh-acc-row-left"><span class="bh-acc-icon">🛡️</span><div><div class="bh-acc-title">सुरक्षा लग र रिपोर्ट</div></div></div>
        <span class="bh-chevron">›</span>
      </button>
      <button type="button" class="bh-acc-row" id="accOpenHelpBtn">
        <div class="bh-acc-row-left"><span class="bh-acc-icon">❓</span><div><div class="bh-acc-title">सहायता र समर्थन</div></div></div>
        <span class="bh-chevron">›</span>
      </button>
      <button type="button" class="bh-acc-row" id="accOpenAboutBtn">
        <div class="bh-acc-row-left"><span class="bh-acc-icon">ℹ️</span><div><div class="bh-acc-title">BazaarHub Nepal को बारेमा</div></div></div>
        <span class="bh-chevron">›</span>
      </button>
    </div>
  `;

  $("accAuthActionBtn")?.addEventListener("click", async () => {
    if (state.currentUser) {
      await auth.signOut();
      toast("लगआउट भयो।");
      renderAccount();
    } else {
      openModal("bhAuthModal");
    }
  });
  $("accOpenMyAdsBtn")?.addEventListener("click", () => showView("myAdsView"));
  $("accOpenPromoBtn")?.addEventListener("click", () => openModal("bhPromoModal"));
  $("accOpenLogsBtn")?.addEventListener("click", () => showView("securityLogsView"));
  $("accOpenHelpBtn")?.addEventListener("click", () => showView("helpSupportView"));
  $("accOpenAboutBtn")?.addEventListener("click", () => openModal("bhAboutModal"));
}

function renderSecurityLogs() {
  const repBox = $("reportedAdsList");
  if (!repBox) return;
  if (!state.reports.length) {
    repBox.innerHTML = `<div style="font-size:0.78rem;color:var(--muted);">कुनै रिपोर्ट छैन।</div>`;
    return;
  }
  repBox.innerHTML = state.reports.map((r) => `
    <div class="log-item"><strong>Ad ID:</strong> ${r.adId} • ${r.reason || "रिपोर्ट"}</div>
  `).join("");
}

function renderOfferChips() {
  const row = $("offerChipsRow");
  if (!row) return;
  row.innerHTML = OFFER_CHIPS.map((amt) => `
    <button type="button" class="offer-chip ${state.offerAmount === amt ? "active" : ""}" data-amt="${amt}">NPR ${amt.toLocaleString("en-IN")}</button>
  `).join("");
  row.querySelectorAll(".offer-chip").forEach((b) => {
    b.addEventListener("click", () => {
      state.offerAmount = Number(b.dataset.amt);
      if ($("selectedOfferAmount")) $("selectedOfferAmount").textContent = state.offerAmount.toLocaleString("en-IN");
      renderOfferChips();
    });
  });
}

function renderChatThreads() {
  const listEl = $("chatThreadsList");
  if (!listEl) return;
  const filtered = state.threads.filter((t) => {
    if (state.chatFilter === "BUYING") return t.role !== "SELLING";
    if (state.chatFilter === "SELLING") return t.role === "SELLING";
    return true;
  });
  if (!filtered.length) {
    listEl.innerHTML = `<div style="font-size:0.78rem;color:var(--muted);">अझै च्याट थ्रेड छैन। कुनै विज्ञापनबाट "च्याट / आवेदन" थिच्नुहोस्।</div>`;
    return;
  }
  listEl.innerHTML = filtered.map((t) => `
    <div class="thread-item ${t.id === state.activeThreadId ? "active" : ""}" data-tid="${t.id}">
      <div><strong>${t.peerName || "विक्रेता"}</strong><div style="font-size:0.72rem;color:var(--muted);">${t.adTitle || ""}</div></div>
      <span style="font-size:0.72rem;">›</span>
    </div>
  `).join("");
  listEl.querySelectorAll(".thread-item").forEach((el) => {
    el.addEventListener("click", () => selectThread(el.dataset.tid));
  });
}

let unsubMessages = null;
function selectThread(threadId) {
  state.activeThreadId = threadId;
  renderChatThreads();
  const t = state.threads.find((x) => x.id === threadId);
  if (t) {
    $("chatPeerTitle").textContent = t.peerName || "विक्रेता";
    $("chatAdSubtitle").textContent = t.adTitle || "BazaarHub Nepal";
  }
  if (unsubMessages) unsubMessages();
  const qMsg = query(collection(db, "chats", threadId, "messages"), orderBy("createdAt", "asc"));
  unsubMessages = onSnapshot(qMsg, (snap) => {
    const box = $("chatMessagesBox");
    if (!box) return;
    const items = snap.docs.map((d) => d.data());
    box.innerHTML = items.length
      ? items.map((m) => `<div style="margin-bottom:6px;"><strong>${m.senderName || "User"}:</strong> ${m.text || ""}</div>`).join("")
      : `<div style="color:var(--muted);">कुराकानी सुरु गर्नुहोस्।</div>`;
    box.scrollTop = box.scrollHeight;
  });
}

async function ensureThreadForAd(ad) {
  const uid = state.currentUser?.uid || "guest";
  const threadId = `${ad.id}_${uid}`;
  const refDoc = doc(db, "chats", threadId);
  const snap = await getDoc(refDoc);
  if (!snap.exists()) {
    await setDoc(refDoc, {
      adId: ad.id,
      adTitle: ad.title || "",
      peerName: ad.sellerName || "Bijay Adhikari",
      buyerUid: uid,
      ownerUid: ad.ownerUid || "",
      updatedAt: serverTimestamp()
    });
  }
  selectThread(threadId);
}

async function uploadAdImage() {
  if (!state.selectedPhotoFile) return DEFAULT_IMG;
  if (state.selectedPhotoFile.size > 4 * 1024 * 1024) {
    throw new Error("फोटो 4MB भन्दा सानो हुनुपर्छ।");
  }
  try {
    const uid = state.currentUser?.uid || "guest";
    const safeName = state.selectedPhotoFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `ads/${uid}/${Date.now()}_${safeName}`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, state.selectedPhotoFile);
    return await getDownloadURL(storageRef);
  } catch {
    return state.selectedPhotoDataUrl || DEFAULT_IMG;
  }
}

function resetPhotoInput() {
  state.selectedPhotoFile = null;
  state.selectedPhotoDataUrl = "";
  const inp = $("newAdPhoto");
  const prev = $("newAdPhotoPreview");
  if (inp) inp.value = "";
  if (prev) {
    prev.src = "";
    prev.style.display = "none";
  }
}

function bindPhotoPreview() {
  const inp = $("newAdPhoto");
  const prev = $("newAdPhotoPreview");
  if (!inp) return;
  inp.addEventListener("change", () => {
    const file = inp.files?.[0];
    if (!file) return resetPhotoInput();
    state.selectedPhotoFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      state.selectedPhotoDataUrl = String(reader.result || "");
      if (prev) {
        prev.src = state.selectedPhotoDataUrl;
        prev.style.display = "block";
      }
    };
    reader.readAsDataURL(file);
  });
}

function bindEvents() {
  populateDistricts77();
  bindPhotoPreview();
  renderOfferChips();
  if ($("selectedOfferAmount")) $("selectedOfferAmount").textContent = state.offerAmount.toLocaleString("en-IN");

  $("logoHome")?.addEventListener("click", () => showView("homeView"));
  $("navHome")?.addEventListener("click", () => showView("homeView"));
  $("navChats")?.addEventListener("click", () => showView("chatsView"));
  $("navMyAds")?.addEventListener("click", () => showView("myAdsView"));
  $("navAccount")?.addEventListener("click", () => showView("accountView"));
  $("navPlus")?.addEventListener("click", () => openModal("bhPostModal"));

  $("closeAuthModal")?.addEventListener("click", () => closeModal("bhAuthModal"));
  $("closePromoModal")?.addEventListener("click", () => closeModal("bhPromoModal"));
  $("closePostModal")?.addEventListener("click", () => { closeModal("bhPostModal"); resetPhotoInput(); });
  $("closeAboutModal")?.addEventListener("click", () => closeModal("bhAboutModal"));
  $("openPromoBtn")?.addEventListener("click", () => openModal("bhPromoModal"));
  $("detailBackBtn")?.addEventListener("click", () => showView("homeView"));

  document.querySelectorAll("#categoryStrip .bh-cat-tile-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#categoryStrip .bh-cat-tile-item").forEach((x) => x.classList.remove("active"));
      btn.classList.add("active");
      state.activeCat = btn.dataset.cat || "All";
      renderAds();
    });
  });

  $("locationSelect")?.addEventListener("change", (e) => { state.district = e.target.value; renderAds(); });
  $("sortSelect")?.addEventListener("change", (e) => { state.sort = e.target.value; renderAds(); });
  $("searchInput")?.addEventListener("input", (e) => {
    state.search = e.target.value.trim();
    if ($("clearSearchBtn")) $("clearSearchBtn").style.display = state.search ? "inline-block" : "none";
    renderAds();
  });
  $("clearSearchBtn")?.addEventListener("click", () => {
    $("searchInput").value = "";
    state.search = "";
    $("clearSearchBtn").style.display = "none";
    renderAds();
  });
  $("minPriceFilter")?.addEventListener("input", (e) => { state.minPrice = e.target.value ? Number(e.target.value) : null; renderAds(); });
  $("maxPriceFilter")?.addEventListener("input", (e) => { state.maxPrice = e.target.value ? Number(e.target.value) : null; renderAds(); });
  $("clearPriceFilterBtn")?.addEventListener("click", () => {
    $("minPriceFilter").value = "";
    $("maxPriceFilter").value = "";
    state.minPrice = null;
    state.maxPrice = null;
    renderAds();
  });

  document.querySelectorAll("#myAdsSubtabs .bh-subtab-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#myAdsSubtabs .bh-subtab-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.myTab = b.dataset.mtab || "ALL_MY";
      renderMyAds();
    });
  });

  $("postAdForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("submitPostAdBtn");
    if (btn) btn.disabled = true;
    try {
      const imgUrl = await uploadAdImage();
      await addDoc(collection(db, "ads"), {
        category: $("newCat").value,
        title: $("newTitle").value.trim(),
        price: Number($("newPrice").value || 0),
        phone: $("newContactPhone").value.trim(),
        district: $("newDistrict").value,
        place: $("newPlace").value.trim(),
        desc: $("newDesc").value.trim(),
        img: imgUrl,
        ownerUid: state.currentUser?.uid || "",
        sellerName: state.currentUser?.displayName || state.currentUser?.email || "Bijay Adhikari",
        createdAt: new Date().toISOString(),
        sold: false
      });
      $("postAdForm").reset();
      resetPhotoInput();
      closeModal("bhPostModal");
      toast("विज्ञापन प्रकाशित भयो!");
      showView("homeView");
    } catch (err) {
      toast("पोस्ट भएन: " + err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $("detailChatBtn")?.addEventListener("click", async () => {
    if (!state.selectedAd) return;
    showView("chatsView");
    await ensureThreadForAd(state.selectedAd);
  });

  $("chatForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.activeThreadId) return toast("पहिले थ्रेड छान्नुहोस्।");
    const txt = $("chatInput").value.trim();
    if (!txt) return;
    await addDoc(collection(db, "chats", state.activeThreadId, "messages"), {
      text: txt,
      senderName: state.currentUser?.displayName || state.currentUser?.email || "तपाईं",
      createdAt: serverTimestamp()
    });
    $("chatInput").value = "";
  });

  $("sendOfferBtn")?.addEventListener("click", async () => {
    if (!state.activeThreadId) return toast("पहिले थ्रेड छान्नुहोस्।");
    await addDoc(collection(db, "chats", state.activeThreadId, "messages"), {
      text: `💰 अफर: NPR ${state.offerAmount.toLocaleString("en-IN")}`,
      senderName: state.currentUser?.displayName || "तपाईं",
      createdAt: serverTimestamp()
    });
    toast("अफर पठाइयो।");
  });

  $("sellerReviewForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.selectedAd) return;
    await addDoc(collection(db, "reviews"), {
      adId: state.selectedAd.id,
      stars: Number($("reviewStarsSelect").value || 5),
      comment: $("reviewCommentInput").value.trim(),
      author: state.currentUser?.displayName || "प्रयोगकर्ता",
      createdAt: serverTimestamp()
    });
    $("reviewCommentInput").value = "";
    toast("समीक्षा सेभ भयो।");
  });

  $("reportAdBtn")?.addEventListener("click", async () => {
    if (!state.selectedAd) return;
    await addDoc(collection(db, "reports"), {
      adId: state.selectedAd.id,
      reason: "प्रयोगकर्ता रिपोर्ट",
      createdAt: serverTimestamp()
    });
    toast("रिपोर्ट दर्ता भयो।");
  });

  $("detailHeartBtn")?.addEventListener("click", () => {
    if (state.selectedAd) toggleSaved(state.selectedAd.id);
  });

  $("detailShareBtn")?.addEventListener("click", async () => {
    if (!state.selectedAd) return;
    try {
      await navigator.clipboard?.writeText(`${state.selectedAd.title} - ${window.location.href}`);
      toast("लिङ्क कपी भयो।");
    } catch {}
  });
}

function initListeners() {
  auth.onAuthStateChanged((user) => {
    state.currentUser = user || null;
    renderAds();
    renderAccount();
  });

  onSnapshot(collection(db, "ads"), (snap) => {
    state.ads = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderAds();
    renderMyAds();
  });

  onSnapshot(collection(db, "chats"), (snap) => {
    state.threads = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderChatThreads();
  });

  onSnapshot(collection(db, "reviews"), (snap) => {
    state.reviews = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (state.selectedAd) renderReviewsForAd(state.selectedAd.id);
  });

  onSnapshot(collection(db, "reports"), (snap) => {
    state.reports = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderSecurityLogs();
  });
}

bindEvents();
initListeners();
