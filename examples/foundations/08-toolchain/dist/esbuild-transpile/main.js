"use strict";
import { cartTotal } from "./cart.js";
const items = [
  { name: "Keyboard", priceCents: 4999, qty: 1 },
  { name: "Mouse", priceCents: 1999, qty: 2 }
];
console.log("Cart total:", cartTotal(items));
import("./admin.js").then((m) => console.log(m.openAdmin()));
