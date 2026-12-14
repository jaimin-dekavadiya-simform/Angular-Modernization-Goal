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
import("./admin-VP6C6FAX.js").then((m) => console.log(m.openAdmin()));
