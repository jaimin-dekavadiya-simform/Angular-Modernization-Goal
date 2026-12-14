import { Component, inject } from '@angular/core';
import { AuthService } from '../core/auth.service';

@Component({
    selector: 'app-admin',
    template: '<h2>Admin</h2><button (click)="auth.logout()">Logout</button>'
})
export class AdminComponent {
  auth = inject(AuthService);
}
