var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// 08-toolchain/src/admin.ts
var admin_exports = {};
__export(admin_exports, {
  openAdmin: () => openAdmin
});
function openAdmin() {
  return "ADMIN_MARKER: admin panel loaded on demand";
}
var init_admin = __esm({
  "08-toolchain/src/admin.ts"() {
    "use strict";
  }
});

// 08-toolchain/src/utils.ts
function formatPrice(cents) {
  return `$${(cents / 100).toFixed(2)}`;
}

// 08-toolchain/src/cart.ts
function cartTotal(items2) {
  const cents = items2.reduce((sum, i) => sum + i.priceCents * i.qty, 0);
  return formatPrice(cents);
}

// 08-toolchain/src/main.ts
var items = [
  { name: "Keyboard", priceCents: 4999, qty: 1 },
  { name: "Mouse", priceCents: 1999, qty: 2 }
];
console.log("Cart total:", cartTotal(items));
Promise.resolve().then(() => (init_admin(), admin_exports)).then((m) => console.log(m.openAdmin()));
