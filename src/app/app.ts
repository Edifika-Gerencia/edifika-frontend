import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Host } from './shared/components/ui/ui';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Host],
  template: `<router-outlet /><app-host />`
})
export class App {}
