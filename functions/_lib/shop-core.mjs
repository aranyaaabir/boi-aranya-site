const locations = {divisions:[1, 2, 3, 4, 5, 6, 7, 8],districts:[[9, 1], [10, 1], [11, 1], [12, 1], [13, 1], [14, 1], [15, 1], [16, 1], [17, 1], [18, 1], [19, 1], [20, 2], [21, 2], [22, 2], [23, 2], [24, 2], [25, 2], [26, 2], [27, 2], [28, 3], [29, 3], [30, 3], [31, 3], [32, 3], [33, 3], [34, 3], [35, 3], [36, 3], [37, 3], [38, 4], [39, 4], [40, 4], [41, 4], [42, 4], [43, 4], [46, 5], [45, 5], [47, 5], [44, 5], [48, 6], [49, 6], [50, 6], [51, 6], [52, 6], [53, 6], [54, 6], [55, 6], [56, 6], [57, 6], [58, 6], [59, 6], [60, 6], [61, 7], [62, 7], [63, 7], [64, 7], [65, 7], [66, 7], [67, 7], [68, 7], [69, 8], [70, 8], [71, 8], [72, 8]],thanas:[[74, 9], [75, 9], [88, 9], [76, 9], [77, 9], [83, 9], [78, 9], [73, 9], [79, 9], [80, 9], [89, 9], [84, 9], [85, 9], [81, 9], [82, 9], [86, 9], [87, 9], [567, 9], [90, 10], [95, 10], [91, 10], [93, 10], [94, 10], [92, 10], [101, 11], [100, 11], [103, 11], [104, 11], [96, 11], [97, 11], [102, 11], [98, 11], [99, 11], [108, 12], [109, 12], [112, 12], [113, 12], [106, 12], [107, 12], [110, 12], [114, 12], [111, 12], [105, 12], [117, 13], [122, 13], [116, 13], [118, 13], [120, 13], [115, 13], [121, 13], [123, 13], [119, 13], [124, 14], [125, 14], [126, 14], [127, 14], [128, 14], [129, 14], [130, 14], [131, 14], [133, 15], [132, 15], [134, 15], [136, 15], [135, 15], [568, 15], [137, 16], [138, 16], [139, 16], [140, 16], [141, 16], [142, 16], [143, 16], [144, 16], [145, 16], [146, 16], [147, 16], [148, 16], [149, 16], [150, 16], [151, 16], [616, 16], [617, 16], [618, 16], [619, 16], [620, 16], [621, 16], [622, 16], [623, 16], [624, 16], [625, 16], [626, 16], [627, 16], [628, 16], [629, 16], [153, 17], [152, 17], [564, 17], [154, 17], [156, 17], [157, 17], [158, 17], [159, 17], [155, 17], [569, 17], [161, 18], [168, 18], [160, 18], [163, 18], [165, 18], [167, 18], [164, 18], [162, 18], [166, 18], [169, 19], [170, 19], [171, 19], [172, 19], [173, 19], [174, 19], [175, 19], [176, 20], [177, 20], [178, 20], [179, 20], [180, 20], [181, 20], [182, 20], [183, 20], [184, 20], [190, 21], [189, 21], [187, 21], [191, 21], [193, 21], [186, 21], [188, 21], [192, 21], [185, 21], [199, 22], [195, 22], [202, 22], [198, 22], [203, 22], [194, 22], [200, 22], [197, 22], [196, 22], [204, 22], [205, 22], [201, 22], [570, 22], [206, 23], [207, 23], [208, 23], [209, 23], [210, 23], [211, 23], [212, 23], [213, 23], [214, 23], [631, 23], [632, 23], [633, 23], [634, 23], [218, 24], [217, 24], [220, 24], [219, 24], [221, 24], [215, 24], [216, 24], [222, 25], [226, 25], [223, 25], [224, 25], [225, 25], [230, 26], [227, 26], [228, 26], [229, 26], [231, 26], [232, 27], [233, 27], [234, 27], [235, 27], [236, 27], [237, 27], [238, 27], [239, 27], [240, 27], [241, 27], [242, 27], [244, 28], [245, 28], [246, 28], [249, 28], [247, 28], [248, 28], [243, 28], [250, 28], [251, 29], [252, 29], [253, 29], [257, 29], [254, 29], [255, 29], [256, 29], [260, 30], [259, 30], [258, 30], [263, 31], [262, 31], [261, 31], [265, 32], [264, 32], [266, 32], [267, 32], [273, 33], [272, 33], [270, 33], [269, 33], [268, 33], [271, 33], [276, 34], [277, 34], [274, 34], [275, 34], [278, 35], [279, 35], [280, 35], [281, 35], [282, 35], [283, 35], [284, 35], [285, 35], [286, 35], [627, 35], [628, 35], [629, 35], [630, 35], [634, 35], [288, 36], [295, 36], [287, 36], [293, 36], [289, 36], [294, 36], [292, 36], [291, 36], [290, 36], [298, 37], [296, 37], [299, 37], [300, 37], [301, 37], [297, 37], [302, 38], [303, 38], [304, 38], [305, 38], [306, 39], [307, 39], [308, 39], [309, 39], [310, 39], [311, 39], [312, 39], [313, 39], [314, 40], [315, 40], [316, 40], [317, 40], [318, 40], [319, 40], [320, 40], [574, 40], [321, 41], [322, 41], [323, 41], [324, 41], [325, 41], [326, 41], [327, 41], [328, 41], [329, 41], [330, 41], [636, 41], [331, 42], [332, 42], [333, 42], [334, 42], [335, 42], [336, 42], [337, 42], [338, 43], [339, 43], [340, 43], [341, 43], [342, 43], [343, 43], [366, 46], [365, 46], [367, 46], [369, 46], [370, 46], [368, 46], [371, 46], [364, 46], [357, 45], [363, 45], [358, 45], [359, 45], [360, 45], [361, 45], [362, 45], [374, 47], [375, 47], [382, 47], [379, 47], [377, 47], [376, 47], [380, 47], [565, 47], [381, 47], [373, 47], [372, 47], [378, 47], [344, 44], [345, 44], [346, 44], [347, 44], [348, 44], [349, 44], [350, 44], [351, 44], [352, 44], [353, 44], [354, 44], [355, 44], [356, 44], [635, 44], [640, 44], [383, 48], [384, 48], [385, 48], [386, 48], [387, 48], [388, 48], [389, 49], [390, 49], [391, 49], [392, 49], [393, 49], [641, 49], [398, 50], [399, 50], [397, 50], [395, 50], [394, 50], [396, 50], [400, 51], [401, 51], [402, 51], [403, 51], [404, 51], [638, 51], [639, 51], [640, 51], [405, 52], [406, 52], [407, 52], [416, 52], [408, 52], [409, 52], [415, 52], [410, 52], [411, 52], [412, 52], [413, 52], [414, 52], [427, 53], [426, 53], [419, 53], [421, 53], [417, 53], [425, 53], [418, 53], [424, 53], [423, 53], [428, 53], [429, 53], [422, 53], [420, 53], [435, 54], [433, 54], [430, 54], [432, 54], [431, 54], [434, 54], [436, 54], [437, 55], [438, 55], [439, 55], [440, 55], [441, 55], [575, 55], [576, 55], [577, 55], [578, 55], [579, 55], [580, 55], [581, 55], [582, 55], [583, 55], [584, 55], [585, 55], [586, 55], [587, 55], [588, 55], [589, 55], [590, 55], [591, 55], [592, 55], [593, 55], [594, 55], [595, 55], [596, 55], [597, 55], [598, 55], [599, 55], [600, 55], [601, 55], [602, 55], [603, 55], [604, 55], [605, 55], [606, 55], [607, 55], [608, 55], [609, 55], [610, 55], [611, 55], [612, 55], [613, 55], [614, 55], [615, 55], [642, 55], [648, 55], [446, 56], [445, 56], [442, 56], [444, 56], [443, 56], [447, 56], [451, 57], [449, 57], [452, 57], [450, 57], [448, 57], [566, 58], [455, 58], [453, 58], [456, 58], [454, 58], [457, 59], [458, 59], [460, 59], [461, 59], [459, 59], [463, 60], [467, 60], [464, 60], [468, 60], [462, 60], [469, 60], [466, 60], [465, 60], [470, 60], [474, 61], [473, 61], [472, 61], [471, 61], [475, 61], [479, 62], [477, 62], [487, 62], [481, 62], [488, 62], [484, 62], [483, 62], [478, 62], [485, 62], [482, 62], [486, 62], [476, 62], [480, 62], [493, 63], [491, 63], [490, 63], [489, 63], [492, 63], [496, 64], [495, 64], [497, 64], [498, 64], [499, 64], [494, 64], [501, 65], [504, 65], [502, 65], [506, 65], [500, 65], [503, 65], [505, 65], [511, 66], [510, 66], [508, 66], [509, 66], [507, 66], [572, 66], [573, 66], [512, 67], [513, 67], [514, 67], [515, 67], [516, 67], [517, 67], [518, 67], [519, 67], [637, 67], [520, 68], [521, 68], [522, 68], [523, 68], [524, 68], [525, 68], [526, 68], [527, 68], [528, 68], [533, 69], [530, 69], [532, 69], [529, 69], [531, 69], [536, 70], [539, 70], [534, 70], [543, 70], [542, 70], [541, 70], [544, 70], [537, 70], [538, 70], [545, 70], [540, 70], [546, 70], [535, 70], [571, 70], [553, 71], [550, 71], [549, 71], [547, 71], [552, 71], [548, 71], [551, 71], [554, 72], [555, 72], [556, 72], [557, 72], [558, 72], [559, 72], [560, 72], [561, 72], [562, 72], [563, 72]]};

// Pure shop rules shared by Pages Functions and tests. No secrets, no network.
export const DELIVERY = { inside_dhaka: 60, outside_dhaka: 120 };
const divisionsById = new Map(locations.divisions.map((id) => [Number(id), true]));
const districtsById = new Map(locations.districts.map(([id, divisionId]) =>
  [Number(id), Number(divisionId)]));
const thanasById = new Map(locations.thanas.map(([id, districtId]) =>
  [Number(id), Number(districtId)]));

export function deliveryZoneForLocation(input) {
  const divisionId = Number(input?.division_id);
  const districtId = Number(input?.district_id);
  const thanaId = Number(input?.thana_id);
  const districtDivisionId = districtsById.get(districtId);
  if (!divisionsById.has(divisionId) || districtDivisionId !== divisionId ||
      thanasById.get(thanaId) !== districtId) return "";
  return districtId === 55 ? "inside_dhaka" : "outside_dhaka";
}

// Bangla keyboards type ০-৯; store and validate ASCII digits.
export function asciiDigits(v) {
  return String(v ?? "").replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
}

export function salePrice(listPrice, discountPercent) {
  const list = Math.max(0, Number(listPrice) || 0);
  const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  return Math.round(list * (100 - pct) / 100);
}

export function deliveryCharge(area) {
  return area === "outside_dhaka" ? DELIVERY.outside_dhaka : DELIVERY.inside_dhaka;
}

export function normalizeKey(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\.(pdf|epub|mobi)$/i, "")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function availabilityKey(title, author) {
  const t = normalizeKey(title);
  const a = normalizeKey(author);
  return t && a ? `${t}::${a}` : "";
}

// Public availability must never carry seller, seller asking price, payout, margin,
// (public shop sale price/discount_price are already public on /shop/).
// customer or payment-account data. Ambiguous title/author keys are dropped.
export function sanitizeAvailability(input) {
  const rows = Array.isArray(input) ? input : [];
  const seen = new Map();
  const ambiguous = new Set();
  for (const row of rows) {
    if (!row || typeof row.slug !== "string" || !/^[a-z0-9][a-z0-9-]{0,120}$/.test(row.slug)) continue;
    const aliases = Array.isArray(row.aliases) ? row.aliases.slice(0, 20) : [];
    const clean = {
      slug: row.slug,
      title: String(row.title || "").slice(0, 300),
      author: String(row.author || "").slice(0, 200),
      cover_url: (typeof row.cover_url === "string" &&
        (/^https:\/\//i.test(row.cover_url) || /^\/assets\/covers\//.test(row.cover_url)))
        ? row.cover_url.slice(0, 500) : null,
      aliases: aliases.map((x) => ({
        title: String(x?.title || "").slice(0, 300),
        author: String(x?.author || "").slice(0, 200),
      })).filter((x) => availabilityKey(x.title, x.author)),
      price: Number.isFinite(+row.price) && +row.price > 0 ? Math.round(+row.price) : null,
      discount_price: Number.isFinite(+row.discount_price) && +row.discount_price > 0 &&
        +row.discount_price < +row.price ? Math.round(+row.discount_price) : null,
      has_new: row.has_new === true,
      has_used: row.has_used === true,
      has_affiliate: row.has_affiliate === true,
      format: ["print","ebook","ebook_bundle"].includes(row.format) ? row.format : "print",
      series_slug: typeof row.series_slug === "string" ? row.series_slug.slice(0,120) : null,
    };
    if (!clean.has_new && !clean.has_used && !clean.has_affiliate) continue;
    const keys = [availabilityKey(clean.title, clean.author),
      ...clean.aliases.map((x) => availabilityKey(x.title, x.author))].filter(Boolean);
    if (!keys.length) continue;
    for (const key of keys) {
      if (seen.has(key) && seen.get(key).slug !== clean.slug) ambiguous.add(key);
      else seen.set(key, clean);
    }
  }
  const bySlug = new Map();
  for (const [key, row] of seen) {
    if (ambiguous.has(key)) continue;
    if (!bySlug.has(row.slug)) bySlug.set(row.slug, row);
  }
  // If every key for a slug was ambiguous, it disappears: fail closed.
  return [...bySlug.values()];
}

export function paymentOptions({ sourceType = "own_stock", manualConfigured = false } = {}) {
  const broker = sourceType === "broker";
  return [
    { id: "cod", enabled: !broker },
    { id: "bkash", enabled: manualConfigured === true },
    { id: "nagad", enabled: manualConfigured === true },
  ];
}

export function validateOrder(input, { manualConfigured = false } = {}) {
  const errors = [];
  const x = input || {};
  const deliveryZone = deliveryZoneForLocation(x);
  if (!/^[a-z0-9][a-z0-9-]{0,120}$/.test(String(x.slug || ""))) errors.push("slug");
  if (!["new", "used"].includes(x.option_type)) errors.push("option_type");
  // Simplified used model: each used copy is its own books row (slug),
  // so used_copy_id is optional; stock reserve is atomic on that row.
  if (String(x.name || "").trim().length < 2) errors.push("name");
  if (!/^01[3-9]\d{8}$/.test(asciiDigits(x.phone).replace(/[\s-]/g, ""))) errors.push("phone");
  if (String(x.address || "").trim().length < 8) errors.push("address");
  if (x.mode === "guest" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(x.email || ""))) errors.push("email");
  if (!deliveryZone) errors.push("location");
  else if (x.area && x.area !== deliveryZone) errors.push("area");
  const qty = Math.floor(Number(x.quantity) || 0);
  if (qty < 1 || qty > 1) errors.push("quantity"); // pilot stock is one copy
  if (!["own_stock", "broker"].includes(x.source_type || "own_stock")) errors.push("source_type");
  const pay = paymentOptions({ sourceType: x.source_type, manualConfigured })
    .find((p) => p.id === x.payment_method);
  if (!pay || !pay.enabled) errors.push("payment_method");
  if (["bkash", "nagad"].includes(x.payment_method) &&
      String(x.payment_reference || "").trim().length < 4) errors.push("payment_reference");
  if (x.idempotency_key && !/^[A-Za-z0-9_-]{8,80}$/.test(String(x.idempotency_key))) errors.push("idempotency_key");
  if (x.website) errors.push("spam"); // honeypot
  return { ok: errors.length === 0, errors, delivery_zone: deliveryZone };
}

export function orderTotal(unitPrice, area) {
  const subtotal = Math.max(0, Math.round(Number(unitPrice) || 0));
  const delivery = deliveryCharge(area);
  return { subtotal, delivery, total: subtotal + delivery };
}

export function swRoute(pathname, mode = "") {
  const path = String(pathname || "/");
  if (path.startsWith("/api/shop/") || path.startsWith("/api/")) return "network-only";
  if (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/assets/admin.")) return "no-store";
  if (path === "/shop" || path.startsWith("/shop/")) return "network-only";
  if (mode === "navigate") return path === "/" ? "root-shell" : "navigation-network";
  return "default";
}

export function canVerifyPayment(role) { return role === "admin"; }
export function canChangePrice(role) { return role === "admin"; }
export function canCancelOrder(status) {
  return ["pending", "confirmed", "payment_pending"].includes(String(status || ""));
}
export function stockAfterReserve(stock, quantity = 1) {
  const s = Math.floor(Number(stock) || 0);
  const q = Math.floor(Number(quantity) || 0);
  return q > 0 && s >= q ? s - q : null;
}
export function stockAfterCancel(stock, quantity = 1) {
  return Math.max(0, Math.floor(Number(stock) || 0)) + Math.max(0, Math.floor(Number(quantity) || 0));
}

// Safe machine reason from a Supabase RPC response. Business failures
// arrive as HTTP 200 {ok:false,error:'out_of_stock'}; SQL exceptions
// (coupon wrapper raises 'coupon_rejected:coupon_phone_limit') arrive
// as PostgREST {code,message} with no error field. Reading only
// data.error dropped every exception reason, so the shop could only
// show a generic failure. Never return raw message text to clients.
export function rpcReason(data) {
  const code = /^[a-z][a-z0-9_]{2,80}$/;
  if (data && typeof data.error === "string" && code.test(data.error)) return data.error;
  const msg = String(data?.message || "");
  const coupon = msg.match(/coupon_rejected:([a-z][a-z0-9_]{2,60})/);
  if (coupon) return coupon[1];
  if (code.test(msg.trim())) return msg.trim();
  if (/permission denied for function create_shop_order|function .*create_shop_order.* does not exist|column .* does not exist/i.test(msg) || data?.code === "42703") {
    return "order_backend_not_ready";
  }
  if (data?.code === "PGRST301" || /jwt expired|invalid jwt/i.test(msg)) {
    return "session_expired";
  }
  return null;
}

export function validateCartOrder(input, { manualConfigured = false } = {}) {
  const errors = []; const x = input || {}; const c = x.customer || {};
  const deliveryZone = deliveryZoneForLocation(c);
  if (String(c.name || "").trim().length < 2) errors.push("name");
  if (!/^01[3-9]\d{8}$/.test(asciiDigits(c.phone).replace(/[\s-]/g, ""))) errors.push("phone");
  if (String(c.address || "").trim().length < 8) errors.push("address");
  if (x.mode !== "account" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email || ""))) errors.push("email");
  if (!deliveryZone) errors.push("location");
  else if (c.area && c.area !== deliveryZone) errors.push("area");
  const items = Array.isArray(x.items) ? x.items : [];
  if (!items.length || items.length > 50) errors.push("items");
  let broker = false;
  const seenUsed = new Set();
  for (const it of items) {
    if (it?.copy_type === "used") {
      if (seenUsed.has(it.slug)) errors.push("items");
      seenUsed.add(it.slug);
    }
    if (!/^[a-z0-9][a-z0-9-]{0,120}$/.test(String(it?.slug || ""))) errors.push("slug");
    const q = Math.floor(Number(it?.quantity) || 0);
    if (q < 1 || q > 99) errors.push("quantity");
    if (it?.copy_type === "used" && q !== 1) errors.push("quantity");
    if (!["own_stock", "broker"].includes(it?.source_type || "own_stock")) errors.push("source_type");
    if (it?.source_type === "broker") broker = true;
  }
  const pay = paymentOptions({ sourceType: broker ? "broker" : "own_stock", manualConfigured }).find((p) => p.id === x.payment_method);
  if (!pay || !pay.enabled) errors.push("payment_method");
  if (["bkash", "nagad"].includes(x.payment_method) && String(x.payment_reference || "").trim().length < 4) errors.push("payment_reference");
  if (x.idempotency_key && !/^[A-Za-z0-9_-]{8,80}$/.test(String(x.idempotency_key))) errors.push("idempotency_key");
  if (x.website) errors.push("spam");
  return { ok: errors.length === 0, errors: [...new Set(errors)], delivery_zone: deliveryZone };
}

// Expired account JWT: PostgREST answers 401/PGRST301 before the RPC
// runs, so no order exists and one guest-key retry is safe (same
// idempotency key). Guest order path is proven; a stale signed-in
// session must not block checkout with a generic error.
export function isAuthExpired(status, data) {
  return status === 401 || data?.code === "PGRST301" ||
    /jwt expired|invalid jwt/i.test(String(data?.message || ""));
}
