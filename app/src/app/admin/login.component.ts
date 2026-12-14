import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
    selector: 'app-login',
    template: '<h2>Login</h2><button (click)="login()">Login as demo</button>'
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);


  login(): void {
    this.auth.login('demo@shop.test', 'demo').subscribe(() => this.router.navigate(['/admin']));
  }
}
