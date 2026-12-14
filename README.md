# FormsUi

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.24.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files. In development, API calls use `/api`; `ng serve` forwards that prefix to `http://127.0.0.1:8080` and removes it before sending the request. Start the API on port 8080 and restart `ng serve` after changing `proxy.conf.json`. To use a separate API host outside this proxy, set the `content` of the `meta[name="forms-api-base-url"]` element in `src/index.html` (for example, `https://api.example.com`) or inject that meta value in the deployment HTML.

The homepage (`/`) links to collection creation and the public option catalog.

To prepare a collection, open `http://localhost:4200/coletas/nova` and choose **Entrar com Google**. The API handles sign-in and sends the browser back to `/coletas/nova`; a cancelled or unsuccessful sign-in returns with `?entrada=nao-concluida` so you can try again. No Forms registration is needed. The editor opens only after `GET /api/sessao` confirms the session. Session requests always use `/api` on the same origin as the UI, regardless of the API host override.

Use **Criar Coleta** once the definition is valid. Editing is paused while the creation request is pending; if creation is not confirmed, you can continue editing the same draft. After confirmation, save the private link: it cannot be recovered and is not an invitation. Use **Sair da conta do Forms** to end the Forms session. Copy any visible private link before confirming sign-out, which clears this tab's draft and confirmation but does not invalidate the link.

To manage a collection's recipients, open the private link from the creation screen (`/coletas/{coletaId}/distribuicao#…`). Save the list first, then explicitly choose **Enviar convites**. Saving does not send anything. Once the attempt starts, the list becomes read-only and cannot be resent. Reopen the same link to check individual outcomes; acceptance by the mail server does not guarantee inbox delivery.

To browse or register reusable option types without signing in, open `/tipos-de-opcoes`. Wait for registration to finish before leaving the page, and save the private link shown after confirmation: public pages never show it again. Open that link to save a new version. Existing questions keep the options they were linked to.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
