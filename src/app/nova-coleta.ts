import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-nova-coleta',
  templateUrl: './nova-coleta.html',
  styleUrl: './nova-coleta.css',
})
export class NovaColeta {
  protected readonly finalidade = signal('');
}
