
export default {
  bootstrap: () => import('./main.server.mjs').then(m => m.default),
  baseHref: "/",
  criticalCssPlans: [[1,"/styles-5INURTSO.css",0,[],[],[]]],
  locale: undefined,
  routes: [
  {
    "renderMode": 2,
    "route": "/"
  },
  {
    "renderMode": 2,
    "preload": [
      "chunk-CPH_9n46.js"
    ],
    "route": "/defer"
  },
  {
    "renderMode": 2,
    "preload": [
      "chunk-DZJxlOl2.js"
    ],
    "route": "/legacy-dynamic"
  },
  {
    "renderMode": 2,
    "preload": [
      "chunk-DZZ0DUeT.js",
      "chunk-DmHHiuKa.js"
    ],
    "route": "/admin"
  },
  {
    "renderMode": 2,
    "preload": [
      "chunk-NcfiICNn.js",
      "chunk-CH5nKOC4.js",
      "chunk-gG7ppvPh.js"
    ],
    "route": "/ssr/product/1"
  },
  {
    "renderMode": 2,
    "preload": [
      "chunk-NcfiICNn.js",
      "chunk-CH5nKOC4.js",
      "chunk-gG7ppvPh.js"
    ],
    "route": "/ssr/product/2"
  },
  {
    "renderMode": 2,
    "preload": [
      "chunk-NcfiICNn.js",
      "chunk-CH5nKOC4.js",
      "chunk-gG7ppvPh.js"
    ],
    "route": "/ssr/product/3"
  },
  {
    "renderMode": 0,
    "preload": [
      "chunk-NcfiICNn.js",
      "chunk-CH5nKOC4.js",
      "chunk-gG7ppvPh.js"
    ],
    "route": "/ssr/product/*"
  },
  {
    "renderMode": 1,
    "preload": [
      "chunk-ixU-wuK2.js"
    ],
    "route": "/ssr/browser-only"
  },
  {
    "renderMode": 0,
    "preload": [
      "chunk-cIfnJxtu.js"
    ],
    "route": "/ssr/hydration"
  },
  {
    "renderMode": 0,
    "preload": [
      "chunk-tfsNRmFW.js"
    ],
    "route": "/ssr/transfer"
  },
  {
    "renderMode": 2,
    "preload": [
      "chunk-Bllx4enT.js",
      "chunk-CH5nKOC4.js",
      "chunk-gG7ppvPh.js"
    ],
    "route": "/perf/images"
  },
  {
    "renderMode": 2,
    "preload": [
      "chunk-CbvampZn.js"
    ],
    "route": "/perf/virtual-scroll"
  }
],
  entryPointToBrowserMapping: undefined,
  assets: {
    "index.csr.html": {size: 454, hash: "79f84662329e1a48", text: () => import("./assets-chunks/index.csr.html.mjs").then(m => m.default)},
    "index.server.html": {size: 971, hash: "51f613d349124de0", text: () => import("./assets-chunks/index.server.html.mjs").then(m => m.default)},
    "perf/virtual-scroll/index.html": {size: 5931, hash: "a447a4be60d21153", text: () => import("./assets-chunks/perf/virtual-scroll/index.html.mjs").then(m => m.default)},
    "admin/index.html": {size: 3440, hash: "0a821e45f4a9085b", text: () => import("./assets-chunks/admin/index.html.mjs").then(m => m.default)},
    "ssr/product/2/index.html": {size: 3969, hash: "738c18c8905f5e79", text: () => import("./assets-chunks/ssr/product/2/index.html.mjs").then(m => m.default)},
    "legacy-dynamic/index.html": {size: 3512, hash: "30755dc28a3ed0f1", text: () => import("./assets-chunks/legacy-dynamic/index.html.mjs").then(m => m.default)},
    "ssr/product/1/index.html": {size: 3991, hash: "2764488764f18e17", text: () => import("./assets-chunks/ssr/product/1/index.html.mjs").then(m => m.default)},
    "index.html": {size: 3379, hash: "5f59b7d818533cc4", text: () => import("./assets-chunks/index.html.mjs").then(m => m.default)},
    "defer/index.html": {size: 5417, hash: "5be668840937ebe2", text: () => import("./assets-chunks/defer/index.html.mjs").then(m => m.default)},
    "perf/images/index.html": {size: 6106, hash: "eb9bc4d4252fae5a", text: () => import("./assets-chunks/perf/images/index.html.mjs").then(m => m.default)},
    "ssr/product/3/index.html": {size: 4003, hash: "b58251f09562fb98", text: () => import("./assets-chunks/ssr/product/3/index.html.mjs").then(m => m.default)}
  },
};
