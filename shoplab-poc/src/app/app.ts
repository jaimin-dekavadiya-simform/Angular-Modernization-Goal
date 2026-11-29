import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { CartStore } from './core/cart/cart.store';

/** App shell: header with a live cart badge (reads a computed) and the routed page below. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-slate-200 bg-white">
      <nav class="mx-auto flex max-w-6xl items-center gap-5 px-4 py-3" aria-label="Main">
        <a routerLink="/" class="text-lg font-bold text-indigo-700">ShopLab</a>
        <a routerLink="/" routerLinkActive="font-semibold" [routerLinkActiveOptions]="{ exact: true }">Catalog</a>
        <a routerLink="/about" routerLinkActive="font-semibold">About</a>
        @if (auth.isAdmin()) {
          <a routerLink="/admin" routerLinkActive="font-semibold">Admin</a>
        }
        <span class="flex-1"></span>
        <a routerLink="/cart" routerLinkActive="font-semibold" data-testid="cart-link">
          Cart <span class="rounded-full bg-indigo-600 px-2 text-sm text-white" data-testid="cart-count">{{ cart.count() }}</span>
        </a>
        @if (auth.user(); as user) {
          <span class="text-sm text-slate-500">{{ user.name }}</span>
          <button type="button" class="underline" (click)="logout()">Sign out</button>
        } @else {
          <a routerLink="/login" routerLinkActive="font-semibold">Sign in</a>
        }
      </nav>
    </header>
    <main class="mx-auto max-w-6xl px-4 py-6">
      <router-outlet />
    </main>
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly cart = inject(CartStore);
  private readonly router = inject(Router);

  protected logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/');
  }
}
