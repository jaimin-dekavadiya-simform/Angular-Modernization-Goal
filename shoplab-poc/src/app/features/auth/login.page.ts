import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormField, email, form, minLength, required, submit } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';

interface LoginModel {
  email: string;
  password: string;
}

/**
 * M3: SIGNAL-BASED FORMS (experimental in v21, so the API may still change; the roadmap says
 * to try it, the checkout form stays on typed reactive forms).
 *
 * The model is a plain signal. `form(model, schema)` wraps it in a tree of "field state"
 * signals (`value()`, `errors()`, `touched()`, `valid()` ...). The `[formField]` directive binds
 * an <input> to a field. There is no FormGroup, no subscription, no valueChanges.
 */
@Component({
  selector: 'app-login-page',
  imports: [FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-4 text-2xl font-semibold">Sign in</h1>
    @if (reason() === 'expired') {
      <p class="mb-3 rounded bg-amber-50 p-3" role="status">Your session expired. Please sign in again.</p>
    }
    <form (submit)="onSubmit($event)" novalidate class="grid max-w-sm gap-3">
      <label class="grid gap-1 text-sm">
        Email
        <input type="email" [formField]="loginForm.email" autocomplete="username" class="rounded border border-slate-300 px-3 py-2" />
        @if (loginForm.email().touched() && loginForm.email().invalid()) {
          <span class="text-red-600" role="alert">Enter a valid email.</span>
        }
      </label>
      <label class="grid gap-1 text-sm">
        Password
        <input type="password" [formField]="loginForm.password" autocomplete="current-password" class="rounded border border-slate-300 px-3 py-2" />
        @if (loginForm.password().touched() && loginForm.password().invalid()) {
          <span class="text-red-600" role="alert">Password must be at least 8 characters.</span>
        }
      </label>
      @if (error(); as message) {
        <p class="text-red-600" role="alert">{{ message }}</p>
      }
      <button type="submit" class="rounded bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700">Sign in</button>
      <p class="text-sm text-slate-500">Demo accounts: user&#64;shoplab.dev / User123! · admin&#64;shoplab.dev / Admin123!</p>
    </form>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  // Bound from the query string by withComponentInputBinding(): /login?returnUrl=/admin
  readonly returnUrl = input<string>();
  readonly reason = input<string>();

  protected readonly error = signal<string | null>(null);

  private readonly model = signal<LoginModel>({ email: '', password: '' });
  protected readonly loginForm = form(this.model, (path) => {
    required(path.email);
    email(path.email);
    required(path.password);
    minLength(path.password, 8);
  });

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);
    // submit() marks every field touched, runs the action only if the form is valid.
    await submit(this.loginForm, async () => {
      const { email, password } = this.model();
      try {
        await firstValueFrom(this.auth.login(email, password));
        await this.router.navigateByUrl(this.returnUrl() || '/');
      } catch (err) {
        this.error.set(
          err instanceof HttpErrorResponse && err.status === 401
            ? 'Wrong email or password.'
            : 'Could not sign in. Is the API running?',
        );
      }
    });
  }
}
