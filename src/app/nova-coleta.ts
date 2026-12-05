import { Component } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ConfiguradorColeta } from './configurador-coleta';
import { criarRascunho } from './definicao-coleta';

@Component({
  selector: 'app-nova-coleta',
  imports: [ReactiveFormsModule, ConfiguradorColeta],
  templateUrl: './nova-coleta.html',
  styleUrl: './nova-coleta.css',
})
export class NovaColeta {
  protected readonly rascunho = criarRascunho();
}
