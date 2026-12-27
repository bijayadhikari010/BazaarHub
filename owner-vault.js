// BazaarHub Nepal - owner-vault.js (v19)
// Public contact & admin display configuration only (never store secrets or passwords here).
window.BH_OWNER = {
  id: "BH-010",
  name: "Bijay Adhikari",
  phone: "9764504195",
  email: "bijayadhikari010@gmail.com",
  handle: "mraloneboy_001",
  location: "Pokhara, Kaski, Nepal"
};

window.BH_IS_OWNER = function (user) {
  if (!user) return false;
  const email = String(user.email || "").trim().toLowerCase();
  const phone = String(user.phone || "").replace(/\D/g, "");
  return email === window.BH_OWNER.email || phone === window.BH_OWNER.phone;
};
