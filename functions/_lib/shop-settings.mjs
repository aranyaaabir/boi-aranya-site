// Admin shop settings (shop_settings table), read server-side with the
// publishable key. Fail-soft to sajano27 defaults: a settings outage must
// never break ordering at the default prices.
export const SHOP_SETTING_DEFAULTS = {
  shop_open: true, cod_enabled: true, qr_enabled: true,
  coupon_enabled: true, delivery_inside: 60, delivery_outside: 120,
  free_delivery_threshold: 0,
};

export async function fetchShopSettings(env) {
  const base = env?.SHOP_SUPABASE_URL ||
    "https://abupzbefkpcwziiponql.supabase.co";
  const key = env?.SHOP_SUPABASE_PUBLISHABLE_KEY || "";
  if (!key) return { ...SHOP_SETTING_DEFAULTS };
  try {
    const res = await fetch(
      `${base}/rest/v1/shop_settings?select=key,value`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(4000) });
    if (!res.ok) return { ...SHOP_SETTING_DEFAULTS };
    const rows = await res.json().catch(() => []);
    const out = { ...SHOP_SETTING_DEFAULTS };
    for (const r of Array.isArray(rows) ? rows : []) {
      if (r && typeof r.key === "string") out[r.key] = r.value;
    }
    return out;
  } catch {
    return { ...SHOP_SETTING_DEFAULTS };
  }
}

// Returns an error code string, or "" when the order may proceed.
// Coupon/delivery changes need the order RPC to apply them (its source is
// not in this repo); until the owner patches it and flips the env flags,
// refuse rather than silently charging the wrong total.
export function shopSettingsGate(input, env, settings) {
  const s = { ...SHOP_SETTING_DEFAULTS, ...(settings || {}) };
  if (s.shop_open === false) return "shop_closed";
  const method = input?.payment_method;
  if (method === "cod" && s.cod_enabled === false) {
    return "payment_method_disabled";
  }
  if (["bkash", "nagad"].includes(method) && s.qr_enabled === false) {
    return "payment_method_disabled";
  }
  const coupon = String(input?.coupon_code || "").trim();
  if (coupon) {
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{2,31}$/.test(coupon)) return "coupon_invalid";
    if (s.coupon_enabled === false) return "coupon_disabled";
    if (env?.SHOP_COUPON_ENABLED !== "true") return "coupon_not_ready";
  }
  const deliveryChanged = Number(s.delivery_inside) !== 60 ||
    Number(s.delivery_outside) !== 120 ||
    Number(s.free_delivery_threshold) > 0;
  if (deliveryChanged && env?.SHOP_SETTINGS_RPC_READY !== "true") {
    return "settings_not_ready";
  }
  return "";
}
