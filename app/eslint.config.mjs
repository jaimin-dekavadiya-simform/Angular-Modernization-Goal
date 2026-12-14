// @ts-check
import tseslint from 'typescript-eslint';
import angular from 'angular-eslint';

/**
 * Architecture rules enforced by tooling, not by good intentions (Milestone 5).
 *
 *   shared  -> may import nothing from core or features        (lowest layer: models, pipes, dumb UI)
 *   core    -> may import shared, never features                (app-wide singletons: auth, http, cart, data)
 *   feature -> may import core and shared, never another feature (features stay independent and lazy-loadable)
 *
 * Nx's `@nx/enforce-module-boundaries` does the same with tags across libraries; this is the
 * zero-dependency version for a single project (see docs/learnings/m5-architecture-testing.md).
 */
const FEATURES = ['catalog', 'cart', 'checkout', 'auth', 'admin', 'about'];

// Regexes match RELATIVE import specifiers only ("../core/x"), so packages such as
// "@angular/core/testing" are never caught by accident.
const restrict = (/** @type {string[]} */ regexes, /** @type {string} */ message) => ({
  'no-restricted-imports': ['error', { patterns: regexes.map((regex) => ({ regex, message })) }],
});
/** shared/core rule: a relative path containing a `core` or `features` segment. */
const layer = (/** @type {string[]} */ names) => String.raw`^(\.\.?/)+(.*/)?(${names.join('|')})(/|$)`;
/** feature rule: "../cart/x" or "../../features/cart/x" (but NOT "../../core/cart/x"). */
const siblings = (/** @type {string[]} */ names) => String.raw`^(\.\./)+(features/)?(${names.join('|')})(/|$)`;

export default tseslint.config(
  { ignores: ['dist/**', '.angular/**', 'node_modules/**', 'e2e/**', 'playwright.config.ts'] },
  {
    files: ['**/*.ts'],
    extends: [...tseslint.configs.recommended, ...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'app', style: 'camelCase' }],
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'app', style: 'kebab-case' }],
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
      '@angular-eslint/prefer-inject': 'error',
    },
  },
  {
    // Test hosts are throwaway components: OnPush is noise there.
    files: ['**/*.spec.ts'],
    rules: { '@angular-eslint/prefer-on-push-component-change-detection': 'off' },
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    rules: {},
  },

  // --- boundaries ---
  {
    files: ['src/app/shared/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: restrict([layer(['core', 'features'])], 'shared must not depend on core or features.'),
  },
  {
    files: ['src/app/core/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: restrict([layer(['features'])], 'core must not depend on features.'),
  },
  ...FEATURES.map((feature) => ({
    files: [`src/app/features/${feature}/**/*.ts`],
    ignores: ['**/*.spec.ts'],
    rules: restrict(
      [siblings(FEATURES.filter((other) => other !== feature))],
      `Feature "${feature}" must not import another feature. Move shared code to core/ or shared/.`,
    ),
  })),
);
